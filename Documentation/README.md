# Jira Script Migration Assistant — Forge Edition

Converts ScriptRunner DC Groovy scripts to Jira Cloud equivalents using Groq LLM.  
Fully hosted on Atlassian Forge. No self-hosted backend required.

---

## Changelog

### v3.0.0 — Current

- **Security — Client-side Sanitisation Layer**  
  Sensitive data (API keys, passwords, tokens, AWS credentials, JWT tokens, PEM keys, database connection strings) is automatically detected and replaced with typed placeholders (e.g. `{{REDACTED_API_TOKEN_1}}`) in the browser before the script is ever sent to the LLM or the Forge resolver. A redaction summary banner is shown after each conversion listing what was found and replaced. See [Security](#security) section for full details.

- **Complexity Scoring Engine**  
  Every conversion now produces a migration complexity score (1–100) with a label (Simple / Low / Moderate / Complex / Critical), an estimated hours range, and a per-factor breakdown. Designed for presales teams to produce accurate effort estimates. See [Complexity Scoring](./COMPLEXITY_SCORING.md) for the full scoring methodology.

- **History bug fix — full input/output capture**  
  Previously, history entries only stored the converted output. History now captures the complete entry: script type, filename, input script, converted output, complexity score, model used, fallback flag, and timestamp. Selecting a history entry fully restores the input panel, script type, filename, and complexity meter — not just the result.

- **Improved prompt engineering**  
  Few-shot examples and system instructions updated to match the official Adaptavist ScriptRunner Cloud documentation. Key improvements: Behaviours now correctly output JavaScript (not Groovy), HAPI examples use the current production API, Workflow Functions group all REST updates into a single PUT call, and async loop warnings are included for Script Listeners.

- **Score out of 100**  
  Complexity is now expressed on a 1–100 scale with graduated per-factor scoring. Volume of operations now matters — 26 custom field operations scores significantly higher than 3. No artificial caps that flatten high-volume scripts.

---

### v2.0.0

- Forge migration from self-hosted Node.js + React (Strategy B — fully Forge-hosted)
- Custom UI with Light / Dark theme toggle
- 4-section collapsible result renderer (Analysis, Cloud Implementation, Limitations, Checklist)
- History sidebar with Forge Storage (last 20 conversions per user)
- Admin-only access — enforced server-side on every resolver invoke
- Export to Markdown
- Primary model: `llama-3.3-70b-versatile` with fallback to `llama-3.1-8b-instant`
- Script type auto-detection on paste
- Keyboard shortcut: `Cmd / Ctrl + Enter` to convert

---

### v1.0.0

- Self-hosted Express + React app
- Groq LLM integration with 4-model cascade
- Single and batch ZIP conversion
- PDF report export

---

## Architecture

```
Atlassian Forge (fully hosted)
├── Custom UI (React)
│   ├── Script input + type selector
│   ├── Client-side sanitisation (secrets redacted before leaving browser)
│   ├── Complexity scoring engine (runs in browser, no network call)
│   ├── 4-section collapsible result renderer
│   ├── Redaction summary banner
│   ├── Complexity meter card (score, hours, factor breakdown)
│   ├── History sidebar (Forge Storage, per user, last 20)
│   ├── Export to Markdown
│   └── Light / Dark theme toggle
└── Forge Resolver (Node.js)
    ├── Admin role check (every invoke, server-side)
    ├── Secondary secrets guard (defence-in-depth)
    ├── Groq API call via @forge/api fetch
    │   ├── Primary:  llama-3.3-70b-versatile
    │   └── Fallback: llama-3.1-8b-instant (triggered on HTTP 429)
    └── Forge Storage read/write (history per accountId)
```

---

## Project Structure

```
jira-script-migration/
├── manifest.yml                          ← Forge app config (scopes, egress, runtime)
├── package.json                          ← Resolver dependencies
├── src/
│   └── index.js                          ← All server-side logic (resolver, Groq, storage)
└── static/
    └── app/
        ├── package.json
        ├── vite.config.js
        ├── index.html
        └── src/
            ├── index.jsx                 ← Entry point + iframe auto-resize
            ├── App.jsx                   ← Main UI, state, bridge wiring
            ├── components/
            │   ├── ResultPanel.jsx       ← 4-section collapsible result renderer
            │   ├── HistorySidebar.jsx    ← History list, delete, clear
            │   ├── ComplexityMeter.jsx   ← Animated score card with factor breakdown
            │   └── RedactionBanner.jsx   ← Sanitisation summary banner
            └── utils/
                ├── sanitize.js           ← Client-side secrets detection + redaction
                └── complexity.js         ← Complexity scoring engine (100-point scale)
```

---

## Prerequisites

- Node.js 20+ (v24.x recommended)
- Atlassian Forge CLI 12+: `npm install -g @forge/cli`
- A Groq API key: https://console.groq.com/keys
- A Jira Cloud site with Jira Admin access

---

## Setup

### 1. Install Forge CLI and log in

```bash
npm install -g @forge/cli
forge login
```

### 2. Register the app

```bash
cd jira-script-migration
forge register
```

Copy the generated app ID into `manifest.yml` under `app.id`.

### 3. Install resolver dependencies

```bash
npm install
```

### 4. Set your Groq API key (encrypted)

```bash
forge variables set GROQ_API_KEY --encrypt
# Paste your Groq API key when prompted
```

Verify:

```bash
forge variables list
```

### 5. Build the frontend

```bash
cd static/app
npm install
npm run build
cd ../..
```

### 6. Deploy to development

```bash
forge deploy
```

### 7. Install on your Jira site

```bash
forge install --site your-site.atlassian.net
```

### 8. Access the app

Jira → Apps menu → **Script Migration Assistant**

> Only Jira Admins can access the tool. Non-admins see an access denied screen.

---

## Deploying to Production

```bash
forge deploy --environment production
forge install --environment production --site your-site.atlassian.net
forge variables set GROQ_API_KEY --encrypt --environment production
```

---

## Local Development (Tunnel)

```bash
# Terminal 1 — start frontend dev server
cd static/app && npm run dev

# Terminal 2 — start Forge tunnel
forge tunnel
```

---

## Security

### Client-side Sanitisation

Before any script leaves the browser, `sanitize.js` scans for and replaces the following with typed placeholders:

| Pattern                        | Placeholder                             |
| ------------------------------ | --------------------------------------- |
| PEM private key blocks         | `{{REDACTED_PRIVATE_KEY_1}}`            |
| AWS access key IDs (`AKIA...`) | `{{REDACTED_AWS_ACCESS_KEY_ID_1}}`      |
| AWS secret access keys         | `{{REDACTED_AWS_SECRET_KEY_1}}`         |
| JWT tokens                     | `{{REDACTED_JWT_TOKEN_1}}`              |
| Bearer token values            | `{{REDACTED_BEARER_TOKEN_1}}`           |
| Basic auth header values       | `{{REDACTED_BASIC_AUTH_CREDENTIALS_1}}` |
| URL-embedded credentials       | `{{REDACTED_URL_CREDENTIALS_1}}`        |
| Database passwords             | `{{REDACTED_DB_PASSWORD_1}}`            |
| Hardcoded variable assignments | `{{REDACTED_HARDCODED_CREDENTIAL_1}}`   |
| API key header values          | `{{REDACTED_API_KEY_1}}`                |
| High-entropy token strings     | `{{REDACTED_API_TOKEN_1}}`              |

The same secret appearing multiple times in a script is replaced with the same placeholder (deduplication). Redaction is Shannon entropy-aware — short or low-entropy strings (e.g. `projectKey = 'TST'`) are not flagged as secrets.

The LLM receives the script with placeholders intact, which is sufficient for it to understand the migration logic without seeing the actual secret values.

### Resolver Guard

As a defence-in-depth measure, the Forge resolver performs a lightweight secondary check for PEM keys, AWS key IDs, and JWT tokens before the Groq API call. If detected, the conversion is rejected with a descriptive error rather than proceeding.

### Admin Enforcement

The admin permission check (`manage:jira-configuration` + `read:jira-work` scopes) runs on every resolver invoke — not just on page load. Client-side UI gating is cosmetic only.

---

## History Storage

### Schema

```
Key:   history:{accountId}
Value: JSON array, max 20 entries, newest first

Entry shape:
{
  id:           string,   // "{timestamp}-{random}"
  timestamp:    string,   // ISO 8601
  filename:     string,   // e.g. "myListener.groovy"
  scriptType:   string,   // "Listener" | "Behaviour" | "Workflow Function" | ...
  script:       string,   // input script (see cap note below)
  model:        string,   // model used for this conversion
  usedFallback: boolean,  // true if 8B fallback was used
  result:       string,   // converted output (capped at 6,000 chars)
  complexity:   object    // { score, label, hours } — stored for history display
}
```

### Storage Cap Note

The input script is capped at **4,000 characters** in storage as a safety measure — the full script is always visible during an active conversion session. If your scripts are typically longer, you can raise this cap to up to **10,000 characters** safely given the 5MB Forge Storage limit and 20-entry history cap:

```js
// In src/index.js, find:
script: script.substring(0, 4000),

// Change to:
script: script.substring(0, 10000),
```

The result is capped at **6,000 characters** in storage. Again this only affects the stored copy — the live conversion result is always shown in full.

---

## Models

| Role     | Model                     | Trigger                          |
| -------- | ------------------------- | -------------------------------- |
| Primary  | `llama-3.3-70b-versatile` | Every conversion                 |
| Fallback | `llama-3.1-8b-instant`    | HTTP 429 (rate limit) or timeout |

When the fallback fires, an amber badge — **⚡ Fast model** — is shown in the result panel header so users are aware output quality may vary.

---

## Rate Limits (Groq Free Tier)

| Model                     | RPM | TPM   | RPD                      |
| ------------------------- | --- | ----- | ------------------------ |
| `llama-3.3-70b-versatile` | 30  | 6,000 | 1,000                    |
| `llama-3.1-8b-instant`    | 30  | 6,000 | 1,000 (separate counter) |

Each conversion uses approximately 2,000–3,000 tokens. Limits apply per organisation, not per user.

---

## Permissions

| Scope                                  | Purpose                                          |
| -------------------------------------- | ------------------------------------------------ |
| `manage:jira-configuration`            | Verify Jira Admin role                           |
| `read:jira-work`                       | Required by `/rest/api/3/mypermissions` endpoint |
| `storage:app`                          | Read/write Forge Storage for history             |
| External fetch: `https://api.groq.com` | Groq API calls from resolver                     |

---

## Upgrading to Paid Groq Tier

Add a credit card to your Groq account (no minimum spend) to unlock:

- 10× higher rate limits
- Up to 500,000 RPD on `llama-3.1-8b-instant`
- Batch API — 50% cheaper for non-real-time bulk jobs

No code changes required.

---

## Marketplace Distribution (Future)

If submitting to the Atlassian Marketplace:

1. Run `forge lint` and resolve all warnings
2. Complete the Atlassian security review process
3. Update `manifest.yml` `app.id` with the Partner Portal ID
4. Ensure `manage:jira-configuration` scope disclosure is accurate
5. Test with a non-admin user to confirm the access denied screen renders correctly
