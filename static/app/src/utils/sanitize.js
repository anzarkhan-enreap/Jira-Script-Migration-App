// static/app/src/utils/sanitize.js
// Client-side pre-processing utility.
// Detects and replaces sensitive values with typed placeholders before
// the script is sent to the Forge resolver or the LLM.
// Nothing in this file makes network calls.

const RULES = [
  // PEM private key blocks — must run first (multiline, greedy)
  {
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    label: "PRIVATE_KEY",
  },
  // AWS access key IDs
  {
    pattern: /\b(AKIA|ASIA|AROA|AIDA|ANPA|ANVA|ASIA)[A-Z0-9]{16}\b/g,
    label: "AWS_ACCESS_KEY_ID",
  },
  // AWS secret access keys (40-char base64-ish strings after common assignment patterns)
  {
    pattern: /(?:aws[_\-]?secret|secretAccessKey|secret_access_key)\s*[:=]\s*["']?([A-Za-z0-9/+=]{40})["']?/gi,
    label: "AWS_SECRET_KEY",
    captureGroup: 1,
  },
  // JWT tokens (three base64url segments)
  {
    pattern: /\beyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\b/g,
    label: "JWT_TOKEN",
  },
  // Bearer token values in strings or header assignments
  {
    pattern: /Bearer\s+([A-Za-z0-9\-._~+/]+=*)/g,
    label: "BEARER_TOKEN",
    captureGroup: 1,
  },
  // Basic auth header values (base64 encoded user:pass)
  {
    pattern: /Basic\s+([A-Za-z0-9+/]{20,}={0,2})/g,
    label: "BASIC_AUTH_CREDENTIALS",
    captureGroup: 1,
  },
  // URLs with embedded credentials: http://user:pass@host
  {
    pattern: /https?:\/\/([^:@\s]+):([^@\s]+)@/g,
    label: "URL_CREDENTIALS",
    captureGroup: 2,
  },
  // Database connection strings with password param
  {
    pattern: /(?:password|passwd|pwd)\s*=\s*["']([^"'\s]{4,})["']/gi,
    label: "DB_PASSWORD",
    captureGroup: 1,
  },
  // Groovy/Java variable assignments to sensitive names
  // e.g. def apiKey = "abc123", String password = 'secret'
  {
    pattern: /\b(?:def|String|final)\s+(?:api[_\-]?key|apikey|api[_\-]?token|apitoken|access[_\-]?token|secret[_\-]?key|secret|password|passwd|pwd|credential|auth[_\-]?token|client[_\-]?secret|private[_\-]?key)\s*=\s*["']([^"']{4,})["']/gi,
    label: "HARDCODED_CREDENTIAL",
    captureGroup: 1,
  },
  // Map/property literal assignments: password: "value", apiKey: 'value'
  {
    pattern: /(?:api[_\-]?key|apitoken|access[_\-]?token|secret[_\-]?key|password|passwd|client[_\-]?secret|auth[_\-]?token)\s*:\s*["']([^"']{4,})["']/gi,
    label: "HARDCODED_CREDENTIAL",
    captureGroup: 1,
  },
  // HTTP header string literals that look like API keys or tokens (high entropy, 20+ chars)
  // e.g. headers: ["X-Api-Key": "sk-abc123..."]
  {
    pattern: /["'](?:x-api-key|x-auth-token|x-access-token|authorization)["']\s*:\s*["']([A-Za-z0-9\-._~+/]{20,})["']/gi,
    label: "API_KEY",
    captureGroup: 1,
  },
  // Generic high-entropy strings assigned with "key" or "token" in the variable name
  // Only matches strings that are plausibly secrets (32+ hex chars, or base64 40+)
  {
    pattern: /\b\w*(?:key|token|secret|passwd)\w*\s*=\s*["']([A-Za-z0-9+/\-_]{32,})["']/gi,
    label: "API_TOKEN",
    captureGroup: 1,
  },
];

// Estimate string entropy — used to avoid flagging short/low-entropy values
// that are clearly not secrets (e.g., a field name like "projectKey = 'TST'")
function shannonEntropy(str) {
  const freq = {};
  for (const c of str) freq[c] = (freq[c] || 0) + 1;
  return Object.values(freq).reduce((h, f) => {
    const p = f / str.length;
    return h - p * Math.log2(p);
  }, 0);
}

function isLikelySecret(value) {
  if (value.length < 8) return false;
  // Low entropy = probably a human-readable word, not a secret
  if (value.length < 20 && shannonEntropy(value) < 3.0) return false;
  return true;
}

/**
 * Sanitises a Groovy script by replacing detected sensitive values
 * with typed placeholders.
 *
 * @param {string} script  Raw input script from the user
 * @returns {{
 *   sanitized: string,       // Script safe to send to LLM
 *   redactions: Array<{      // Summary of what was replaced
 *     label: string,
 *     placeholder: string,
 *     count: number
 *   }>,
 *   redactionCount: number
 * }}
 */
export function sanitizeScript(script) {
  if (!script?.trim()) return { sanitized: script, redactions: [], redactionCount: 0 };

  let result = script;
  const counters = {};     // label → counter for unique placeholder numbering
  const seen = new Map();  // original value → placeholder (deduplicates same secret)
  const redactionMap = {}; // label → count for the summary

  for (const rule of RULES) {
    rule.pattern.lastIndex = 0;

    result = result.replace(rule.pattern, (fullMatch, ...groups) => {
      const capturedValue = rule.captureGroup != null
        ? groups[rule.captureGroup - 1]
        : fullMatch;

      if (!capturedValue || !isLikelySecret(capturedValue)) return fullMatch;

      // Reuse the same placeholder if the same secret appears more than once
      if (seen.has(capturedValue)) {
        const placeholder = seen.get(capturedValue);
        redactionMap[rule.label] = (redactionMap[rule.label] || 0) + 1;
        return fullMatch.replace(capturedValue, placeholder);
      }

      counters[rule.label] = (counters[rule.label] || 0) + 1;
      const placeholder = `{{REDACTED_${rule.label}_${counters[rule.label]}}}`;
      seen.set(capturedValue, placeholder);
      redactionMap[rule.label] = (redactionMap[rule.label] || 0) + 1;

      return fullMatch.replace(capturedValue, placeholder);
    });
  }

  const redactions = Object.entries(redactionMap).map(([label, count]) => ({
    label,
    placeholder: `{{REDACTED_${label}_*}}`,
    count,
  }));

  return {
    sanitized: result,
    redactions,
    redactionCount: redactions.reduce((s, r) => s + r.count, 0),
  };
}