// App.jsx — Forge Custom UI entry point
// Uses @forge/bridge invoke() to call the Forge resolver
// No axios, no fetch to external APIs directly — all through the resolver

import React, { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@forge/bridge";
import ResultPanel from "./components/ResultPanel";
import HistorySidebar from "./components/HistorySidebar";
import { sanitizeScript } from "./utils/sanitize";
import RedactionBanner from "./components/RedactionBanner";
import { scoreComplexity } from "./utils/complexity";
import ComplexityMeter from "./components/ComplexityMeter";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────
const SCRIPT_TYPES = [
  "Listener",
  "Behaviour",
  "Workflow Function",
  "Custom Field",
  "Script Console",
];

const CHAR_LIMIT = 20000;
const CHAR_WARN = 8000;

// Auto-detect script type from content
function detectScriptType(code) {
  if (!code?.trim()) return null;
  const lower = code.toLowerCase();
  if (lower.includes("postfunction") || lower.includes("transitionissue"))
    return "Workflow Function";
  if (
    lower.includes("getfieldbyid") ||
    lower.includes("sethidden") ||
    lower.includes("setmandatory")
  )
    return "Behaviour";
  // if (lower.includes("customfieldtype") || lower.includes("customfield"))
  //   return "Custom Field";
  if (
    lower.includes("event.issue") ||
    lower.includes("issuelinkupdated") ||
    lower.includes("onissue")
  )
    return "Listener";
  //if (lower.includes("componentaccessor")) return "Listener"; // most common in DC listeners
  return null;
}

// ─────────────────────────────────────────────
// Theme toggle — persisted in localStorage
// ─────────────────────────────────────────────
function useTheme() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("sma-theme") || "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("sma-theme", theme);
    } catch {}
  }, [theme]);

  const toggle = () => setTheme((t) => (t === "light" ? "dark" : "light"));
  return [theme, toggle];
}

// ─────────────────────────────────────────────
// APP
// ─────────────────────────────────────────────
export default function App() {
  const [theme, toggleTheme] = useTheme();

  // Access control
  const [accessChecked, setAccessChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // Form state
  const [scriptType, setScriptType] = useState("Listener");
  const [filename, setFilename] = useState("script.groovy");
  const [script, setScript] = useState(
    `import com.atlassian.jira.component.ComponentAccessor\n\ndef user = ComponentAccessor.jiraAuthenticationContext.loggedInUser\ndef issue = event.issue\nlog.debug("Issue \${issue.key} updated by \${user.displayName}")`,
  );
  const [detectedType, setDetectedType] = useState(null);

  // Conversion state
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState("");
  const [model, setModel] = useState("");
  const [usedFallback, setUsedFallback] = useState(false);
  const [latencyMs, setLatencyMs] = useState(null);
  const [status, setStatus] = useState(null); // { type: 'error'|'success'|'warning', message }
  const [redactionSummary, setRedactionSummary] = useState({
    redactions: [],
    redactionCount: 0,
  });
  // History state
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [activeHistoryId, setActiveHistoryId] = useState(null);

  const statusTimer = useRef(null);
  const [complexity, setComplexity] = useState(null);

  // ── Verify admin access on mount
  useEffect(() => {
    (async () => {
      try {
        // A lightweight check: attempt a getHistory call — if it comes back with
        // an access error we know the user isn't admin
        const resp = await invoke("getHistory");
        if (resp?.error?.includes("Access denied")) {
          setIsAdmin(false);
        } else {
          setIsAdmin(true);
          setHistory(resp?.history ?? []);
        }
      } catch {
        setIsAdmin(false);
      } finally {
        setAccessChecked(true);
        setHistoryLoading(false);
      }
    })();
  }, []);

  // ── Auto-detect script type on paste/change (debounced)
  const detectTimer = useRef(null);
  useEffect(() => {
    clearTimeout(detectTimer.current);
    detectTimer.current = setTimeout(() => {
      const detected = detectScriptType(script);
      setDetectedType(detected !== scriptType ? detected : null);
    }, 600);
    return () => clearTimeout(detectTimer.current);
  }, [script, scriptType]);

  // ── Show status banner then auto-dismiss
  const showStatus = useCallback((type, message, duration = 4000) => {
    clearTimeout(statusTimer.current);
    setStatus({ type, message });
    if (duration > 0) {
      statusTimer.current = setTimeout(() => setStatus(null), duration);
    }
  }, []);

  // ── Convert
  const handleConvert = useCallback(async () => {
    if (!script.trim()) {
      showStatus("error", "Please paste a Groovy script before converting.");
      return;
    }
    if (script.length > CHAR_LIMIT) {
      showStatus(
        "error",
        `Script is too long (${script.length.toLocaleString()} chars). Max is ${CHAR_LIMIT.toLocaleString()}.`,
      );
      return;
    }

    setLoading(true);
    setResult("");
    setStatus(null);
    setActiveHistoryId(null);
    setRedactionSummary({ redactions: [], redactionCount: 0 });
    setComplexity(null);
    const start = Date.now();

    try {
      // Sanitise before the script leaves the browser
      const { sanitized, redactions, redactionCount } = sanitizeScript(script);
      setRedactionSummary({ redactions, redactionCount });

      // Score complexity on the original script (before redaction, patterns still intact)
      const complexityResult = scoreComplexity(script, scriptType);
      setComplexity(complexityResult);

      const resp = await invoke("convert", {
        scriptType,
        script: sanitized,
        filename,
        complexity: complexityResult,
      });

      if (resp?.error) {
        showStatus("error", resp.error, 0);
        return;
      }

      setResult(resp.result ?? "");
      setModel(resp.model ?? "");
      setUsedFallback(resp.usedFallback ?? false);
      setLatencyMs(Date.now() - start);
      setActiveHistoryId(resp.id);

      if (resp.usedFallback) {
        showStatus(
          "warning",
          "Rate limit hit — converted with fast fallback model. Quality may vary.",
          6000,
        );
      } else {
        showStatus("success", "Conversion complete.", 3000);
      }

      // Refresh history
      const histResp = await invoke("getHistory");
      if (histResp?.history) setHistory(histResp.history);
    } catch (err) {
      showStatus("error", "An unexpected error occurred. Please try again.", 0);
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [scriptType, script, filename, showStatus]);

  // ── Load history entry
  const handleSelectHistory = useCallback((entry) => {
    setActiveHistoryId(entry.id);
    setResult(entry.result ?? "");
    setModel(entry.model ?? "");
    setUsedFallback(entry.usedFallback ?? false);
    setLatencyMs(null);
    setScriptType(entry.scriptType ?? "Listener");
    setFilename(entry.filename ?? "script.groovy");
    setScript(entry.script ?? ""); // ← restore input
    setComplexity(
      entry.script // ← re-score
        ? scoreComplexity(entry.script, entry.scriptType ?? "Listener")
        : null,
    );
    setStatus(null);
  }, []);
  // ── Delete history entry
  const handleDeleteEntry = useCallback(
    async (id) => {
      await invoke("deleteEntry", { id });
      setHistory((prev) => prev.filter((e) => e.id !== id));
      if (activeHistoryId === id) {
        setActiveHistoryId(null);
        setResult("");
      }
    },
    [activeHistoryId],
  );

  // ── Clear all history
  const handleClearAll = useCallback(async () => {
    await invoke("clearHistory");
    setHistory([]);
    setActiveHistoryId(null);
    setResult("");
    showStatus("success", "History cleared.", 3000);
  }, [showStatus]);

  // ── Keyboard shortcut: Cmd/Ctrl + Enter to convert
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        if (!loading) handleConvert();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [loading, handleConvert]);

  // ─────────────────────────────────────────────
  // RENDER — loading / access denied states
  // ─────────────────────────────────────────────
  if (!accessChecked) {
    return (
      <div
        className="app-shell"
        style={{ alignItems: "center", justifyContent: "center" }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 12,
            color: "var(--text-secondary)",
          }}
        >
          <div
            className="spinner spinner-dark"
            style={{ width: 24, height: 24 }}
          />
          <span style={{ fontSize: 13 }}>Checking permissions…</span>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="app-shell">
        <div className="access-denied">
          <div className="access-denied-icon">🔒</div>
          <h2>Admin Access Required</h2>
          <p>
            The Script Migration Assistant is restricted to Jira Admins. Contact
            your site administrator to request access.
          </p>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────
  // MAIN RENDER
  // ─────────────────────────────────────────────
  const charCount = script.length;
  const charClass =
    charCount > CHAR_LIMIT ? "danger" : charCount > CHAR_WARN ? "warning" : "";

  return (
    <div className="app-shell">
      {/* ── Header ── */}
      <header className="app-header">
        <div className="app-logo">
          <div className="app-logo-icon">⚡</div>
          <div className="app-logo-text">
            Script Migration <span>Assistant</span>
          </div>
        </div>
        <div className="header-actions">
          <span style={{ fontSize: 11, color: "var(--text-tertiary)" }}>
            DC → Cloud
          </span>
          <button
            className="theme-toggle"
            onClick={toggleTheme}
            title="Toggle theme"
          >
            {theme === "light" ? "🌙" : "☀️"}
          </button>
        </div>
      </header>

      {/* ── Content ── */}
      <div className="app-content">
        {/* ── Main Panel ── */}
        <main className="main-panel">
          {/* Status banner */}
          {status && (
            <div className={`status-banner ${status.type}`}>
              {status.type === "error" && "✕ "}
              {status.type === "success" && "✓ "}
              {status.type === "warning" && "⚠ "}
              {status.message}
              <button
                onClick={() => setStatus(null)}
                style={{
                  marginLeft: "auto",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "inherit",
                  fontSize: 14,
                }}
              >
                ✕
              </button>
            </div>
          )}
          {/* Redaction summary — shown after sanitisation */}
          <RedactionBanner
            redactions={redactionSummary.redactions}
            redactionCount={redactionSummary.redactionCount}
          />
          {/* Complexity meter — shown after conversion */}
          <ComplexityMeter complexity={complexity} />
          {/* Input card */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">📄 Groovy Script Input</span>
              <span style={{ fontSize: 11, color: "var(--text-tertiary)" }}>
                ⌘/ Ctrl +Enter to convert
              </span>
            </div>
            <div className="card-body">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Script Type</label>
                  <select
                    className="form-select"
                    value={scriptType}
                    onChange={(e) => setScriptType(e.target.value)}
                  >
                    {SCRIPT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  {detectedType && (
                    <div
                      className="detect-badge"
                      onClick={() => {
                        setScriptType(detectedType);
                        setDetectedType(null);
                      }}
                      title="Click to apply detected type"
                    >
                      🔍 Detected: {detectedType} — apply?
                    </div>
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label">Filename</label>
                  <input
                    className="form-input"
                    value={filename}
                    onChange={(e) => setFilename(e.target.value)}
                    placeholder="script.groovy"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Groovy Script</label>
                <textarea
                  className="script-textarea"
                  value={script}
                  onChange={(e) => setScript(e.target.value)}
                  placeholder="Paste your ScriptRunner DC Groovy script here…"
                  rows={10}
                  spellCheck={false}
                />
                <div className={`char-count ${charClass}`}>
                  {charCount.toLocaleString()} / {CHAR_LIMIT.toLocaleString()}{" "}
                  chars
                  {charClass === "warning" && " · nearing limit"}
                  {charClass === "danger" && " · exceeds limit"}
                </div>
              </div>

              <div className="action-row">
                <button
                  className="btn btn-primary"
                  onClick={handleConvert}
                  disabled={loading || !script.trim() || charCount > CHAR_LIMIT}
                >
                  {loading ? (
                    <>
                      <span className="spinner" />
                      Converting…
                    </>
                  ) : (
                    "⚡ Convert"
                  )}
                </button>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    setScript("");
                    setResult("");
                    setStatus(null);
                    setActiveHistoryId(null);
                  }}
                  disabled={loading}
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          {/* Result card */}
          <ResultPanel
            result={result}
            loading={loading}
            model={model}
            usedFallback={usedFallback}
            latencyMs={latencyMs}
          />
        </main>

        {/* ── Sidebar ── */}
        <HistorySidebar
          history={history}
          activeId={activeHistoryId}
          onSelect={handleSelectHistory}
          onDelete={handleDeleteEntry}
          onClearAll={handleClearAll}
          loading={historyLoading}
        />
      </div>
    </div>
  );
}
