// static/app/src/utils/complexity.js
// Client-side complexity scoring engine — 100-point scale.
// Runs entirely in the browser — no LLM call, no network request.
//
// Design principles:
// - Graduated scoring per factor: volume matters (26 custom fields ≠ 3 custom fields)
// - Each factor has a defined ceiling that reflects real migration effort
// - Score is a direct 1-100 value, no normalisation distortion
// - Hour bands are calibrated to real-world ScriptRunner migration effort

// ─────────────────────────────────────────────
// SCORE BANDS — 1 to 100
// ─────────────────────────────────────────────
const SCORE_BANDS = [
  { min: 1,  max: 20,  label: "Simple",   hours: "2 – 4h",   color: "#059669" },
  { min: 21, max: 40,  label: "Low",      hours: "4 – 8h",   color: "#0891b2" },
  { min: 41, max: 60,  label: "Moderate", hours: "8 – 16h",  color: "#d97706" },
  { min: 61, max: 80,  label: "Complex",  hours: "16 – 32h", color: "#ea580c" },
  { min: 81, max: 100, label: "Critical", hours: "32 – 60h", color: "#dc2626" },
];

// ─────────────────────────────────────────────
// GRADUATED SCORER HELPER
// Returns points based on which bracket `count` falls into.
// brackets: [ [maxCount, points], ... ] — matched top-down
// ─────────────────────────────────────────────
function graduated(count, brackets) {
  for (const [threshold, pts] of brackets) {
    if (count <= threshold) return pts;
  }
  return brackets[brackets.length - 1][1];
}

// ─────────────────────────────────────────────
// RULES
// Each rule:
//   id, label, description
//   detect(script, scriptType) → raw count
//   score(count) → points contributed (already graduated, no external cap needed)
//   maxPoints — for UI display only
// ─────────────────────────────────────────────
const RULES = [
  // ── Behaviour type flat bonus (testing overhead)
  {
    id: "behaviour_type",
    label: "Behaviour script",
    description: "Behaviour scripts require significant UI regression testing in Cloud — all affected field interactions must be verified",
    maxPoints: 10,
    detect: (_script, scriptType) => scriptType === "Behaviour" ? 1 : 0,
    score: (count) => count > 0 ? 10 : 0,
  },

  // ── ComponentAccessor / DC Java APIs — highest weight
  // Counts unique API manager types (not raw occurrences) to avoid inflation from repeated calls to same API
  {
    id: "component_accessor",
    label: "ComponentAccessor / DC Java APIs",
    description: "Each unique DC Java API manager must be replaced with a Cloud equivalent — this is the primary migration effort driver",
    maxPoints: 25,
    detect: (script) => {
      const matches = script.match(
        /ComponentAccessor\s*\.\s*\w+|IssueManager|UserManager|ProjectManager|CustomFieldManager|WorkflowManager|VersionManager|GroupManager|PermissionManager|SearchService|CommentManager|AttachmentManager|IssueLinkManager/g
      );
      if (!matches) return 0;
      // Count unique manager types
      return new Set(matches.map(m => m.includes('.') ? m.split('.')[0].trim() : m.trim())).size;
    },
    score: (count) => graduated(count, [
      [0, 0], [1, 8], [2, 15], [3, 20], [Infinity, 25]
    ]),
  },

  // ── External system integrations
  {
    id: "external_integrations",
    label: "External system integrations",
    description: "HTTP calls to external systems require rebuilding authentication, error handling, and retry logic in Cloud",
    maxPoints: 20,
    detect: (script) => {
      const matches = script.match(
        /httpClient|HttpClient|RestTemplate|new URL\(|HttpURLConnection|URLConnection|OkHttpClient|CloseableHttpClient|unirest|Unirest|\.get\(["']http|\.post\(["']http|openConnection|HttpGet|HttpPost|HttpPut|HttpDelete/g
      );
      return matches ? matches.length : 0;
    },
    score: (count) => graduated(count, [
      [0, 0], [1, 8], [3, 14], [Infinity, 20]
    ]),
  },

  // ── Workflow and transition logic
  {
    id: "workflow_logic",
    label: "Workflow & transition logic",
    description: "Workflow transitions and post-functions require Forge functions or Jira Automation rewrites and full workflow regression testing",
    maxPoints: 15,
    detect: (script) => {
      const matches = script.match(
        /transitionIssue|postFunction|WorkflowManager|actionId|getActionId|workflowAction|WorkflowTransitionUtil|TransitionOptions|issueService\.transition|addWorkflowFunc/gi
      );
      return matches ? matches.length : 0;
    },
    score: (count) => graduated(count, [
      [0, 0], [2, 6], [5, 10], [Infinity, 15]
    ]),
  },

  // ── Custom field operations — volume matters significantly
  // 26 custom field ops is a fundamentally different migration effort to 3
  {
    id: "custom_fields",
    label: "Custom field operations",
    description: "Each custom field operation requires ID remapping between DC and Cloud — high volumes indicate complex field-heavy logic",
    maxPoints: 20,
    detect: (script) => {
      const matches = script.match(
        /getCustomFieldObject|setCustomFieldValue|getCustomFieldValue|customFieldManager|customfield_\d+|getCustomFieldObjectByName|getCustomFieldObjectById/gi
      );
      return matches ? matches.length : 0;
    },
    score: (count) => graduated(count, [
      [0, 0], [5, 5], [15, 10], [25, 15], [Infinity, 20]
    ]),
  },

  // ── REST API calls — volume matters
  // 31 REST calls indicates complex data orchestration
  {
    id: "rest_calls",
    label: "REST API calls",
    description: "High REST call volume indicates complex data orchestration that needs careful Cloud re-authentication and batching",
    maxPoints: 15,
    detect: (script) => {
      const matches = script.match(
        /\/rest\/api\/|\.get\(|\.post\(|\.put\(|\.delete\(|httpGet|httpPost|httpPut|httpDelete|requestJira/g
      );
      return matches ? matches.length : 0;
    },
    score: (count) => graduated(count, [
      [0, 0], [5, 4], [15, 8], [25, 12], [Infinity, 15]
    ]),
  },

  // ── Branching / conditional complexity
  // Deep conditionals signal business logic that needs careful re-validation
  {
    id: "branching",
    label: "Conditional & branching logic",
    description: "Complex conditional logic requires thorough business logic validation after migration",
    maxPoints: 10,
    detect: (script) => {
      const matches = script.match(/\bif\s*\(|\belse\s+if\s*\(|\bswitch\s*\(|\bcase\s+|\bwhile\s*\(|\bfor\s*\(|\?.*:/g);
      return matches ? matches.length : 0;
    },
    score: (count) => graduated(count, [
      [0, 0], [5, 3], [15, 6], [Infinity, 10]
    ]),
  },

  // ── Script size — proxy for hidden complexity
  {
    id: "lines_of_code",
    label: "Script size",
    description: "Larger scripts have more surface area for edge cases and hidden dependencies",
    maxPoints: 15,
    detect: (script) => {
      return script.split('\n').filter(l => l.trim() && !l.trim().startsWith('//')).length;
    },
    score: (lines) => graduated(lines, [
      [0, 0], [20, 0], [50, 3], [100, 7], [200, 11], [Infinity, 15]
    ]),
  },
];

// ─────────────────────────────────────────────
// BAND LOOKUP
// ─────────────────────────────────────────────
function getBand(score) {
  return SCORE_BANDS.find(b => score >= b.min && score <= b.max)
    ?? SCORE_BANDS[SCORE_BANDS.length - 1];
}

// ─────────────────────────────────────────────
// MAIN EXPORT
// ─────────────────────────────────────────────
export function scoreComplexity(script, scriptType) {
  if (!script?.trim()) {
    const band = getBand(1);
    return { score: 1, ...band, factors: [], totalRaw: 0 };
  }

  let total = 0;
  const factors = [];

  for (const rule of RULES) {
    const count = rule.detect(script, scriptType);
    if (count === 0) continue;

    const points = rule.score(count);
    if (points === 0) continue;

    total += points;
    factors.push({
      id: rule.id,
      label: rule.label,
      description: rule.description,
      count,
      points,
      maxPoints: rule.maxPoints,
    });
  }

  // Cap at 100, floor at 1
  const score = Math.min(100, Math.max(1, Math.round(total)));
  const band = getBand(score);

  return {
    score,
    label: band.label,
    hours: band.hours,
    color: band.color,
    factors,
    totalRaw: total,
  };
}