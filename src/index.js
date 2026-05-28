// src/resolvers/index.js
// Forge resolver — runs server-side on Atlassian infrastructure
// No express, no axios, no filesystem. Uses @forge/api exclusively.

import Resolver from "@forge/resolver";
import api, { route } from "@forge/api";
import { kvs as storage } from "@forge/kvs";
import { chat } from "@forge/llm";

const resolver = new Resolver();

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────
const PRIMARY_MODEL = "claude-opus-4-6"; 
//const PRIMARY_MODEL = "claude-sonnet-4-20250514"; //claude-sonnet-4-20250514
const FALLBACK_MODEL = "claude-haiku-4-5-20251001"; //claude-haiku-4-5-20251001
const MAX_HISTORY = 20;

// ─────────────────────────────────────────────
// PROMPT BLOCKS (preserved exactly from original)
// ─────────────────────────────────────────────
const SYSTEM_PROMPT = `You are an expert ScriptRunner migration engineer specialising in converting ScriptRunner for Jira Data Center (DC) scripts to their correct ScriptRunner for Jira Cloud equivalents.

You have deep knowledge of:
- HAPI (the Cloud-native Groovy API for Script Listeners, Scripted Fields, Scheduled Jobs, Workflow Functions)
- Behaviours JavaScript/TypeScript API for Cloud (completely different from DC Behaviours)
- Jira Cloud REST API v3 (used via Unirest-style HTTP calls in Cloud Groovy scripts)
- The key platform differences between DC (Java API / ComponentAccessor) and Cloud (REST API / HAPI)

Never hallucinate APIs. Never use ComponentAccessor or any Jira DC Java APIs in Cloud output.`;

const INSTRUCTIONS_BLOCK = `
CRITICAL RULES — FOLLOW EXACTLY:

1. LANGUAGE PER SCRIPT TYPE (this is non-negotiable):
   - Script Listeners → Groovy (use HAPI where possible)
   - Workflow Functions → Groovy (use HAPI where possible, group all field updates into ONE REST call)
   - Scripted Fields → Groovy (use HAPI or REST API)
   - Scheduled Jobs → Groovy (use HAPI)
   - Behaviours → JavaScript or TypeScript ONLY (never Groovy — this is a hard rule for Cloud)
   - Script Console → Groovy (use HAPI)

2. HAPI RULES (for Groovy scripts):
   - Use Issues.getByKey(issue.key as String) — NOT ComponentAccessor
   - Use issue.update { setCustomFieldValue('Field Name', value) } for updates
   - Use Issues.search("JQL query") for bulk operations
   - Use issue.addComment("text") for comments
   - Use issue.transition('Status') { setResolution('name') } for transitions
   - Group ALL field updates into a single issue.update {} block — multiple update calls cause multiple notifications

3. BEHAVIOURS RULES (JavaScript only):
   - Use formField.setHidden(true/false) to show/hide fields
   - Use formField.setRequired(true/false) to make fields mandatory
   - Use formField.setReadOnly(true/false) for read-only
   - Use formField.setValue(value) to set a value
   - The affected field is what you select in the UI — the script controls how IT behaves
   - Scripts run on page load AND when a watched field changes

4. REST API RULES (when HAPI doesn't cover the use case):
   - Always use Jira Cloud REST API v3: /rest/api/3/...
   - Use Unirest-style HTTP calls available in ScriptRunner Cloud
   - Get custom field IDs first via GET /rest/api/3/field
   - Group updates: PUT /rest/api/3/issue/{key} with all fields in one call

5. ASYNC AWARENESS:
   - Cloud scripts execute asynchronously — updates happen after page load
   - Script Listeners MUST check current values before updating to avoid infinite trigger loops
   - Event processing order is not guaranteed when multiple scripts fire on the same event

6. UNSUPPORTED IN CLOUD — always flag these with ⚠️:
   - Direct Java API access (ComponentAccessor, IssueManager, etc.)
   - Behaviours in Jira Service Management portals
   - Move Issue screen Behaviours
   - Bulk operation Behaviours
   - REST API edits bypassing the UI won't trigger Behaviours

OUTPUT FORMAT — MUST FOLLOW EXACTLY:
---
SECTION 1 — ANALYSIS
[What the DC script does, what APIs it uses, what Cloud feature maps to it]

SECTION 2 — CLOUD IMPLEMENTATION
[Working Cloud code with inline comments. State which tool to use: ScriptRunner Listener / Behaviour / Workflow Function / Script Console]

SECTION 3 — LIMITATIONS & DIFFERENCES
[What changed, what's not supported, async caveats, important warnings]

SECTION 4 — MIGRATION CHECKLIST
[Step-by-step actions the admin needs to take in the ScriptRunner UI]
---
END OF INSTRUCTIONS.
`;

const FEW_SHOT_BLOCK = `
### FEW-SHOT EXAMPLE 1 — Script Listener (DC Java API → Cloud HAPI)

[DC SCRIPT — Listener]
\`\`\`groovy
import com.atlassian.jira.component.ComponentAccessor

def issue = event.issue
def customFieldManager = ComponentAccessor.getCustomFieldManager()
def cf = customFieldManager.getCustomFieldObjectByName("Subtask Count")
def subTasks = issue.getSubTaskObjects()
issue.setCustomFieldValue(cf, subTasks.size() as Double)
\`\`\`
---
SECTION 1 — ANALYSIS
This DC listener reads the subtask count of an issue and updates a custom numeric field using ComponentAccessor and the Java API. In Cloud, ComponentAccessor is not available — all Jira interaction must go through HAPI or the REST API.

SECTION 2 — CLOUD IMPLEMENTATION
Tool: ScriptRunner Cloud → Script Listeners
Trigger events: Issue Created, Issue Updated, Issue Deleted

\`\`\`groovy
// Cloud HAPI Listener — Update parent subtask count
// IMPORTANT: Check before updating to avoid infinite trigger loop
def eventIssue = Issues.getByKey(issue.key as String)
def subTasks = eventIssue.getSubTaskObjects()
def subTaskCount = subTasks.size()

logger.info("Updating Subtask Count for \${eventIssue.getKey()} to \${subTaskCount}")

eventIssue.update {
    setCustomFieldValue('Subtask Count', subTaskCount)
}
\`\`\`

SECTION 3 — LIMITATIONS & DIFFERENCES
- ComponentAccessor removed — replaced by HAPI Issues.getByKey()
- Cloud scripts run asynchronously; the field update happens after page load
- The listener will re-fire when the parent is updated — ensure the event condition is scoped to subtask issue types only to avoid loops
- setCustomFieldValue() in HAPI takes the field name as a String, not a CustomField object

SECTION 4 — MIGRATION CHECKLIST
- [ ] Navigate to ScriptRunner → Script Listeners → Create Listener
- [ ] Set trigger events: Issue Created, Issue Updated, Issue Deleted
- [ ] Set Evaluate Condition to filter subtask issue types only (e.g. issue.fields.issuetype.subtask == true)
- [ ] Paste Cloud script into Code to run field
- [ ] Verify custom field name matches exactly: "Subtask Count"
- [ ] Test by creating a subtask and checking parent field


### FEW-SHOT EXAMPLE 2 — Behaviour (DC Groovy → Cloud JavaScript)

[DC SCRIPT — Behaviour]
\`\`\`groovy
import com.onresolve.jira.groovy.user.FormField
import com.onresolve.jira.groovy.user.FieldBehaviours

def cfManager = ComponentAccessor.getCustomFieldManager()
def priorityField = getFieldById(getFieldChanged())

if (priorityField.value == "High") {
    def justification = getFieldByName("Justification")
    justification.setRequired(true)
    justification.setHidden(false)
} else {
    def justification = getFieldByName("Justification")
    justification.setRequired(false)
    justification.setHidden(true)
}
\`\`\`
---
SECTION 1 — ANALYSIS
This DC Behaviour makes the Justification field mandatory and visible when Priority is set to High. In Cloud, Behaviours use JavaScript/TypeScript — NOT Groovy. The API is completely different: you select the affected field in the UI and write a script that controls it.

SECTION 2 — CLOUD IMPLEMENTATION
Tool: ScriptRunner Cloud → Behaviours
Affected field: Justification
View types: Create, View/Edit, Transition

\`\`\`javascript
// Cloud Behaviours script — JavaScript
// Affected field: Justification
// This script runs on page load and when Priority field changes

// Get the current value of the Priority field
const priority = await jira.getFieldValue("priority");

if (priority && priority.name === "High") {
    // Make Justification visible and required
    formField.setHidden(false);
    formField.setRequired(true);
} else {
    // Hide and make optional for all other priorities
    formField.setHidden(true);
    formField.setRequired(false);
}
\`\`\`

SECTION 3 — LIMITATIONS & DIFFERENCES
- ⚠️ Behaviours in Cloud use JavaScript, NOT Groovy — this is a hard requirement
- The field model is inverted: in DC the changed field triggers the script; in Cloud you pick the affected field and the script controls it
- Behaviours do NOT work in JSM customer portals
- Behaviours do NOT fire for REST API updates or bulk operations
- The Justification field must exist as a custom field in your Cloud instance

SECTION 4 — MIGRATION CHECKLIST
- [ ] Install Behaviours companion app from Atlassian Marketplace (free with ScriptRunner licence)
- [ ] Navigate to ScriptRunner → Behaviours → Create Behaviour
- [ ] Map to the relevant project(s) and issue type(s)
- [ ] Add field: Justification → click Add Script
- [ ] Set "Watch field" to Priority so script runs when Priority changes
- [ ] Paste Cloud JavaScript into the script editor
- [ ] Test with switch user or create issue with High priority


### FEW-SHOT EXAMPLE 3 — Workflow Function (DC Java API → Cloud REST API)

[DC SCRIPT — Workflow Post-Function]
\`\`\`groovy
import com.atlassian.jira.component.ComponentAccessor
import java.sql.Timestamp

def customFieldManager = ComponentAccessor.getCustomFieldManager()
def versionManager = ComponentAccessor.getVersionManager()
def project = issue.getProjectObject()
def version = versionManager.getVersion(project.getId(), "1.0")
def textCf = customFieldManager.getCustomFieldObjectByName("Release Notes")

issue.setFixVersions([version])
issue.setCustomFieldValue(textCf, "Migrated to Cloud")
issue.store()
\`\`\`
---
SECTION 1 — ANALYSIS
This DC post-function sets a fix version and updates a custom text field in a single workflow transition. In Cloud, all field updates must use the REST API and must be grouped into a single PUT call to avoid multiple notifications.

SECTION 2 — CLOUD IMPLEMENTATION
Tool: ScriptRunner Cloud → Workflow Functions (Post Function)

\`\`\`groovy
// Cloud Workflow Post-Function — group ALL updates into ONE REST call
// Step 1: Get the custom field ID for "Release Notes"
def fieldResponse = get('/rest/api/3/field')
    .header('Content-Type', 'application/json')
    .asObject(List)

def releaseNotesFieldId = null
if (fieldResponse.status == 200) {
    releaseNotesFieldId = fieldResponse.body
        .find { it.name == 'Release Notes' }?.id
} else {
    logger.error("Failed to fetch fields: \${fieldResponse.status}")
    return
}

// Step 2: Get the fix version ID
def versionsResponse = get("/rest/api/3/project/\${issue.fields.project.key}/versions")
    .header('Content-Type', 'application/json')
    .asObject(List)

def versionId = null
if (versionsResponse.status == 200) {
    versionId = versionsResponse.body.find { it.name == '1.0' }?.id
}

// Step 3: Group ALL field updates into a single PUT call
def updateBody = [
    update: [
        fixVersions: [[set: [[id: versionId]]]],
        (releaseNotesFieldId): [[set: "Migrated to Cloud"]]
    ]
]

def updateResponse = put("/rest/api/3/issue/\${issue.key}")
    .header('Content-Type', 'application/json')
    .body(updateBody)
    .asString()

if (updateResponse.status != 204) {
    logger.error("Update failed: \${updateResponse.status} \${updateResponse.body}")
}
\`\`\`

SECTION 3 — LIMITATIONS & DIFFERENCES
- ⚠️ ComponentAccessor, IssueManager, and all Java APIs are unavailable in Cloud
- Multiple separate REST calls = multiple Jira notifications — always group into one PUT
- Custom field IDs must be fetched dynamically (no getCustomFieldObjectByName in Cloud)
- issue.store() does not exist in Cloud — use REST API PUT instead
- Fix version must be referenced by ID not by name in REST API

SECTION 4 — MIGRATION CHECKLIST
- [ ] Navigate to ScriptRunner → Workflow Functions → add Post Function to your transition
- [ ] Verify fix version "1.0" exists in your Cloud project
- [ ] Verify "Release Notes" custom field exists in Cloud
- [ ] Paste Cloud script and test on a staging transition first
- [ ] Check ScriptRunner Logs (Execution History) if script fails
- [ ] Confirm single notification fires (not multiple) after transition


### FEW-SHOT EXAMPLE 4 — Scheduled Job / Script Console (DC → Cloud HAPI)

[DC SCRIPT — Script Console / Scheduled Job]
\`\`\`groovy
import com.atlassian.jira.component.ComponentAccessor
import com.atlassian.jira.issue.search.SearchProvider

def searchProvider = ComponentAccessor.getComponent(SearchProvider)
def jqlString = 'project = TEST AND status = "In Progress" AND updated <= -7d'
def issues = ComponentAccessor.getIssueManager().getIssueObjects(
    searchProvider.searchOverrideSecurity(jqlString, null, PagerFilter.getUnlimitedFilter(), null).issues
)
issues.each { issue ->
    issue.addComment(null, "This issue has been stale for 7+ days.")
    issue.store()
}
\`\`\`
---
SECTION 1 — ANALYSIS
This DC script finds stale In Progress issues via JQL and adds a comment to each. In Cloud, HAPI's Issues.search() replaces the SearchProvider and addComment() replaces the Java comment API.

SECTION 2 — CLOUD IMPLEMENTATION
Tool: ScriptRunner Cloud → Script Console (run once) or Scheduled Job (recurring)

\`\`\`groovy
// Cloud HAPI — Add comment to stale In Progress issues
// Works in Script Console or as a Scheduled Job

def staleIssues = Issues.search('project = TEST AND status = "In Progress" AND updated <= -7d')

logger.info("Found \${staleIssues.size()} stale issues")

staleIssues.each { staleIssue ->
    staleIssue.addComment("This issue has been stale for 7+ days. Please provide an update.")
    logger.info("Comment added to \${staleIssue.getKey()}")
}
\`\`\`

SECTION 3 — LIMITATIONS & DIFFERENCES
- SearchProvider and IssueManager removed — replaced by HAPI Issues.search()
- addComment() in HAPI takes only the comment string (no user param needed)
- issue.store() removed — HAPI persists changes automatically
- Cloud scripts run asynchronously — schedule timing is approximate
- For Scheduled Jobs, set Run as: ScriptRunner Add-On User for system-level access

SECTION 4 — MIGRATION CHECKLIST
- [ ] For one-time use: ScriptRunner → Script Console → paste and Run
- [ ] For recurring: ScriptRunner → Jobs → Create Job → set cron schedule
- [ ] Set Run as: ScriptRunner Add-On User
- [ ] Test JQL in Jira issue search first to verify it returns expected issues
- [ ] Check ScriptRunner Logs after first run
`;

function buildPrompt({ scriptType, script, filename }) {
  return [
    INSTRUCTIONS_BLOCK,
    FEW_SHOT_BLOCK,
    `### USER SCRIPT\nFilename: ${filename}\nType: ${scriptType}\n\n\`\`\`groovy\n${script}\n\`\`\``
  ].join("\n\n");
}

// ─────────────────────────────────────────────
// ADMIN CHECK
// Uses manage:jira-configuration scope.
// Called on every resolver invoke — never trust client-side gating alone.
// ─────────────────────────────────────────────
async function isJiraAdmin() {
  try {
    const resp = await api
      .asUser()
      .requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
    const data = await resp.json();
    return data?.permissions?.ADMINISTER?.havePermission === true;
  } catch {
    return false;
  }
}

// ─────────────────────────────────────────────
// FORGE LLM CALL — primary with fallback
// Uses @forge/llm — no API key required, handled by Atlassian platform.
// Primary:  claude-sonnet-4-20250514  (balanced capability/speed)
// Fallback: claude-haiku-4-5-20251001 (fast, triggered on rate limit)
// ─────────────────────────────────────────────
async function callForgeLLM(prompt, model) {
  const response = await chat({
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: prompt }
    ],
    temperature: 0.1,
    max_completion_tokens: 3500
  });

  // content may be a string or an array of text blocks depending on model
  const raw = response?.choices?.[0]?.message?.content;
  const text = Array.isArray(raw)
    ? raw.map((b) => (b.type === "text" ? b.text : "")).join("")
    : raw;

  if (!text?.trim()) throw new Error("Empty response from Forge LLM.");
  return text.trim();
}

async function callLLMWithFallback(prompt) {
  try {
    const text = await callForgeLLM(prompt, PRIMARY_MODEL);
    return { model: PRIMARY_MODEL, text, usedFallback: false };
  } catch (err) {
    // Only fall back on rate limit — not on auth or validation errors
    const isRateLimit =
      err?.status === 429 ||
      err?.context?.responseText?.toLowerCase().includes("rate");
    if (!isRateLimit) throw err;

    console.warn(`Primary model rate-limited, falling back to ${FALLBACK_MODEL}`);
    const text = await callForgeLLM(prompt, FALLBACK_MODEL);
    return { model: FALLBACK_MODEL, text, usedFallback: true };
  }
}

// ─────────────────────────────────────────────
// STORAGE HELPERS
// Key pattern: history:{accountId}
// Stores last MAX_HISTORY entries, newest first.
// Input script capped at 4,000 chars; result capped at 6,000 chars.
// ─────────────────────────────────────────────
function storageKey(accountId) {
  return `history:${accountId}`;
}

async function readHistory(accountId) {
  try {
    const raw = await storage.get(storageKey(accountId));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

async function writeHistory(accountId, entry) {
  const history = await readHistory(accountId);
  const updated = [entry, ...history].slice(0, MAX_HISTORY);
  await storage.set(storageKey(accountId), updated);
}

async function deleteHistoryEntry(accountId, id) {
  const history = await readHistory(accountId);
  const updated = history.filter((e) => e.id !== id);
  await storage.set(storageKey(accountId), updated);
}

async function clearHistory(accountId) {
  await storage.delete(storageKey(accountId));
}

// ─────────────────────────────────────────────
// RESOLVER FUNCTIONS
// ─────────────────────────────────────────────

// convert — main conversion endpoint
resolver.define("convert", async ({ payload, context }) => {
  if (!(await isJiraAdmin())) {
    return { error: "Access denied. This tool requires Jira Admin permissions." };
  }

  const { scriptType, script, filename, complexity } = payload;
  if (!scriptType || !script?.trim()) {
    return { error: "Missing scriptType or script content." };
  }

  if (script.length > 20000) {
    return { error: "Script too large. Please keep input under 20,000 characters." };
  }

  try {
    const prompt = buildPrompt({ scriptType, script: script.trim(), filename: filename || "script.groovy" });
    const { model, text, usedFallback } = await callLLMWithFallback(prompt);

    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      filename: filename || "script.groovy",
      scriptType,
      script: script.substring(0, 4000),     // cap: see README Storage Cap Note
      model,
      usedFallback,
      result: text.substring(0, 6000),        // cap: result stored truncated
      complexity: complexity ?? null           // scored client-side, stored for history display
    };

    const accountId = context?.accountId;
    if (accountId) {
      await writeHistory(accountId, entry);
    }

    return { success: true, model, usedFallback, result: text, id: entry.id };
  } catch (err) {
    console.error("Conversion error:", err);
    return {
      error:
        err.name === "AbortError"
          ? "Request timed out. The model took too long — please try again."
          : `Conversion failed: ${err.message}`
    };
  }
});

// getHistory — returns stored conversion history for current user
resolver.define("getHistory", async ({ context }) => {
  if (!(await isJiraAdmin())) {
    return { error: "Access denied." };
  }

  const accountId = context?.accountId;
  if (!accountId) return { history: [] };

  const history = await readHistory(accountId);
  return { history };
});

// deleteEntry — removes a single history entry
resolver.define("deleteEntry", async ({ payload, context }) => {
  if (!(await isJiraAdmin())) {
    return { error: "Access denied." };
  }

  const { id } = payload;
  const accountId = context?.accountId;
  if (!accountId || !id) return { error: "Missing id." };

  await deleteHistoryEntry(accountId, id);
  return { success: true };
});

// clearHistory — wipes all history for current user
resolver.define("clearHistory", async ({ context }) => {
  if (!(await isJiraAdmin())) {
    return { error: "Access denied." };
  }

  const accountId = context?.accountId;
  if (!accountId) return { error: "No account context." };

  await clearHistory(accountId);
  return { success: true };
});

export const handler = resolver.getDefinitions();