# Complexity Scoring Methodology

## Jira Script Migration Assistant — v3.0.0

This document explains how the migration complexity score is calculated, what each factor means, and how to interpret the output for presales estimation purposes.

---

## Overview

The complexity engine analyses a ScriptRunner DC Groovy script entirely in the browser — no network call, no LLM involvement. It produces:

- A **numeric score from 1 to 100**
- A **complexity label** (Simple / Low / Moderate / Complex / Critical)
- An **estimated hours range** for migration effort
- A **per-factor breakdown** showing what drove the score

The score is designed to reflect real-world migration effort as experienced by ScriptRunner engineers, not just superficial code metrics.

---

## Score Bands

| Score    | Label    | Estimated Hours | Typical Script Profile                                                                                                |
| -------- | -------- | --------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1 – 20   | Simple   | 2 – 4h          | Minimal DC-specific APIs, few field operations, direct HAPI equivalent exists                                         |
| 21 – 40  | Low      | 4 – 8h          | Some ComponentAccessor usage, limited custom field work, straightforward rewrite                                      |
| 41 – 60  | Moderate | 8 – 16h         | Multiple DC Java APIs, moderate field operations or REST calls, some business logic                                   |
| 61 – 80  | Complex  | 16 – 32h        | Heavy DC API usage, high-volume field/REST operations, workflow logic, external integrations                          |
| 81 – 100 | Critical | 32 – 60h        | Bespoke architecture, multiple external systems, complex workflow transitions, Behaviour scripts with extensive logic |

---

## Scoring Factors

The engine evaluates eight independent factors. Each factor uses **graduated scoring** — the more occurrences detected, the higher the points, up to each factor's ceiling. This means a script with 26 custom field operations scores significantly higher than one with 3, reflecting the real difference in migration effort.

---

### 1. Behaviour Script Type

**Maximum: 10 points | Flat bonus**

If the selected script type is **Behaviour**, a flat 10-point bonus is applied.

**Why:** Behaviours in Jira Cloud use JavaScript/TypeScript — a completely different language and API model from DC Groovy Behaviours. Every Behaviour migration requires:

- Full rewrite in JavaScript
- Re-testing every affected field interaction in every applicable screen
- Verification across Create, Edit, and Transition views
- Validation that Behaviours do not fire unexpectedly via REST API updates

Even a short Behaviour script carries higher effort than an equivalent Listener or Workflow Function due to this testing overhead.

---

### 2. ComponentAccessor / DC Java APIs

**Maximum: 25 points | Graduated by unique manager count**

Detects direct usage of Jira DC Java APIs:
`ComponentAccessor`, `IssueManager`, `UserManager`, `ProjectManager`, `CustomFieldManager`, `WorkflowManager`, `VersionManager`, `GroupManager`, `PermissionManager`, `CommentManager`, `AttachmentManager`, `IssueLinkManager`, `SearchService`

Scoring is based on the number of **unique manager types** used (not raw call count), since using the same manager 10 times is cheaper to migrate than using 3 different managers:

| Unique manager types | Points |
| -------------------- | ------ |
| 0                    | 0      |
| 1                    | 8      |
| 2                    | 15     |
| 3                    | 20     |
| 4 or more            | 25     |

**Why:** Each DC Java API manager has no direct Cloud equivalent — it must be replaced with either HAPI, the Jira Cloud REST API v3, or a Forge function. Finding the right Cloud replacement, rewriting the logic, and testing it accounts for the majority of migration effort in most scripts.

---

### 3. External System Integrations

**Maximum: 20 points | Graduated by call count**

Detects outbound HTTP calls to external systems:
`httpClient`, `HttpClient`, `RestTemplate`, `HttpURLConnection`, `OkHttpClient`, `CloseableHttpClient`, `Unirest`, `.get("http`, `.post("http`, `openConnection`, `HttpGet`, `HttpPost`, `HttpPut`, `HttpDelete`

| External calls detected | Points |
| ----------------------- | ------ |
| 0                       | 0      |
| 1                       | 8      |
| 2 – 3                   | 14     |
| 4 or more               | 20     |

**Why:** External integrations require rebuilding authentication (credentials stored in DC config need Cloud equivalents), error handling, retry logic, and often timeout management. Each external endpoint is a dependency that must be re-verified in the Cloud environment. Multiple integration points compound this significantly.

---

### 4. Workflow & Transition Logic

**Maximum: 15 points | Graduated by occurrence count**

Detects workflow-specific patterns:
`transitionIssue`, `postFunction`, `WorkflowManager`, `actionId`, `workflowAction`, `WorkflowTransitionUtil`, `TransitionOptions`, `issueService.transition`, `addWorkflowFunc`

| Occurrences | Points |
| ----------- | ------ |
| 0           | 0      |
| 1 – 2       | 6      |
| 3 – 5       | 10     |
| 6 or more   | 15     |

**Why:** Workflow post-functions and transition validators in Cloud must be implemented as Forge functions or Jira Automation rules — neither of which has a direct 1:1 mapping to DC post-functions. The workflow itself must be reconfigured in Cloud, and full transition testing is required for every affected workflow step.

---

### 5. Custom Field Operations

**Maximum: 20 points | Graduated by operation count**

Detects custom field read/write patterns:
`getCustomFieldObject`, `setCustomFieldValue`, `getCustomFieldValue`, `customFieldManager`, `customfield_XXXXX`, `getCustomFieldObjectByName`, `getCustomFieldObjectById`

| Operations detected | Points |
| ------------------- | ------ |
| 0                   | 0      |
| 1 – 5               | 5      |
| 6 – 15              | 10     |
| 16 – 25             | 15     |
| 26 or more          | 20     |

**Why:** Custom field IDs differ between DC and Cloud instances — every field reference must be remapped. Additionally, the DC API uses Java objects while the Cloud API uses field IDs and JSON values. A script with 26 custom field operations has 26 potential remapping points and a much larger surface area for regressions than one with 3.

---

### 6. REST API Calls

**Maximum: 15 points | Graduated by call count**

Detects internal Jira REST calls:
`/rest/api/`, `.get(`, `.post(`, `.put(`, `.delete(`, `httpGet`, `httpPost`, `httpPut`, `httpDelete`, `requestJira`

| Calls detected | Points |
| -------------- | ------ |
| 0              | 0      |
| 1 – 5          | 4      |
| 6 – 15         | 8      |
| 16 – 25        | 12     |
| 26 or more     | 15     |

**Why:** REST calls in DC scripts typically use the DC authentication context implicitly. In Cloud, each call must be made with the correct Cloud authentication scope (`asApp()` vs `asUser()`), and the REST API v3 response shapes differ from v2. High REST call volume indicates complex data orchestration that needs careful re-implementation and batching (multiple separate updates cause multiple notifications in Cloud).

---

### 7. Conditional & Branching Logic

**Maximum: 10 points | Graduated by occurrence count**

Detects logical branching patterns:
`if (`, `else if (`, `switch (`, `case `, `while (`, `for (`, ternary operators (`? :`)

| Branch points detected | Points |
| ---------------------- | ------ |
| 0                      | 0      |
| 1 – 5                  | 3      |
| 6 – 15                 | 6      |
| 16 or more             | 10     |

**Why:** High branching complexity indicates business logic that must be individually validated after migration. Each conditional path represents a test case. Scripts with extensive branching cannot be "spot-tested" — they require systematic test coverage for each path to confirm the Cloud equivalent behaves identically.

---

### 8. Script Size

**Maximum: 15 points | Graduated by non-comment line count**

Counts non-empty, non-comment lines of code.

| Lines of code | Points |
| ------------- | ------ |
| < 20          | 0      |
| 20 – 50       | 3      |
| 51 – 100      | 7      |
| 101 – 200     | 11     |
| 200 or more   | 15     |

**Why:** Script size is a proxy for hidden complexity — undocumented edge cases, implicit dependencies, and logic that is difficult to understand without deep reading. Larger scripts take longer to analyse, longer to rewrite correctly, and longer to test thoroughly.

---

## How the Total Score is Calculated

Each factor contributes its graduated points to a running total. The factors are independent — points stack without a global normalisation step.

```
Total score = sum of all factor points
            = capped at 100, floored at 1
```

The theoretical maximum (all factors at ceiling) is approximately 130 — meaning if a script hits every factor's maximum, it scores 100 (Critical). In practice, a score of 70–80 already represents a genuinely difficult migration.

### Example: Your 13k Character Script

| Factor                               | Detected | Points                   |
| ------------------------------------ | -------- | ------------------------ |
| ComponentAccessor ×3 unique managers | 3        | 20                       |
| Custom field operations ×26          | 26       | 20                       |
| REST API calls ×31                   | 31       | 15                       |
| Script size (200+ lines)             | 200+     | 15                       |
| **Total**                            |          | **70 → Complex, 16–32h** |

---

## Using This for Presales Estimation

### Direct multiplication approach

The score is designed to support a straightforward multiplication model:

```
Estimated hours = midpoint of band hours × resource rate multiplier

Example:
  Score: 70 → Complex → 16–32h band → midpoint 24h
  Senior engineer rate multiplier: 1.0×  →  24h
  Junior engineer rate multiplier: 1.5×  →  36h
  Mixed team multiplier:           1.2×  →  ~29h
```

### For bulk migrations

When assessing a catalogue of DC scripts:

1. Run each script through the tool
2. Record the score and hours band for each
3. Sum the midpoint hours across all scripts
4. Apply a portfolio complexity buffer (typically 15–20% for integration testing and environment setup)

### Calibrating the model

The scoring is calibrated against typical ScriptRunner migration engagements. If your team consistently finds that scores are under- or over-estimating actual effort, the graduated brackets in `static/app/src/utils/complexity.js` can be adjusted per engagement without affecting any other part of the application.

---

## Limitations

- The engine analyses static patterns — it cannot evaluate runtime behaviour, data volumes, or business logic correctness
- Custom field operation count may include false positives from comments or string literals
- REST call detection includes generic `.get()` and `.post()` patterns which may catch non-HTTP calls in some scripts
- Complexity score is an estimate, not a guarantee — always validate with an engineer review for Critical-rated scripts before committing to a fixed-price engagement
