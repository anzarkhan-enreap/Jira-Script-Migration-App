// ResultPanel.jsx
// Parses the 4-section output from Groq and renders each in a collapsible card
import React, { useState, useCallback } from "react";

const SECTION_DEFS = [
  { key: "analysis",    label: "Analysis",                 number: 1, icon: "🔍" },
  { key: "impl",        label: "Cloud Implementation",     number: 2, icon: "☁️" },
  { key: "limitations", label: "Limitations & Differences",number: 3, icon: "⚠️" },
  { key: "checklist",   label: "Migration Checklist",      number: 4, icon: "✅" },
];

// Parse the LLM output into 4 keyed sections
function parseSections(text) {
  const sections = {};

  const patterns = [
    { key: "analysis",    regex: /SECTION\s+1\s*[—\-]+\s*ANALYSIS([\s\S]*?)(?=SECTION\s+2|$)/i },
    { key: "impl",        regex: /SECTION\s+2\s*[—\-]+\s*CLOUD\s+IMPLEMENTATION([\s\S]*?)(?=SECTION\s+3|$)/i },
    { key: "limitations", regex: /SECTION\s+3\s*[—\-]+\s*LIMITATIONS.*?([\s\S]*?)(?=SECTION\s+4|$)/i },
    { key: "checklist",   regex: /SECTION\s+4\s*[—\-]+\s*MIGRATION\s+CHECKLIST([\s\S]*?)(?=$)/i },
  ];

  for (const { key, regex } of patterns) {
    const match = text.match(regex);
    sections[key] = match ? match[1].trim() : null;
  }

  // If parsing failed entirely, put everything in analysis
  const hasAny = Object.values(sections).some(Boolean);
  if (!hasAny) {
    sections.analysis = text;
  }

  return sections;
}

// Render text with inline code blocks highlighted
function FormattedText({ text }) {
  if (!text) return <span className="text-tertiary">—</span>;

  // Split on ```lang ... ``` code blocks
  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("```")) {
          const lines = part.split("\n");
          const lang = lines[0].replace("```", "").trim() || "text";
          const code = lines.slice(1, -1).join("\n");
          return (
            <pre key={i} style={{ margin: "10px 0" }}>
              <code className={`lang-${lang}`}>{code}</code>
            </pre>
          );
        }
        return (
          <span key={i} style={{ whiteSpace: "pre-wrap" }}>
            {part}
          </span>
        );
      })}
    </>
  );
}

function CopyButton({ text, size = "sm" }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard not available in some iframe contexts
    }
  }, [text]);

  return (
    <button
      className={`btn btn-ghost btn-${size}`}
      onClick={handleCopy}
      title="Copy section"
    >
      {copied ? "✓ Copied" : "Copy"}
    </button>
  );
}

function Section({ def, content, defaultOpen }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`result-section ${open ? "open" : ""}`}>
      <div className="result-section-header" onClick={() => setOpen(!open)}>
        <div className="result-section-title">
          <span className="section-number">{def.number}</span>
          <span>{def.icon} {def.label}</span>
        </div>
        <div className="result-section-actions">
          {open && content && <CopyButton text={content} />}
          <span className="chevron">▼</span>
        </div>
      </div>
      {open && (
        <div className="result-section-body">
          <pre>
            <FormattedText text={content} />
          </pre>
        </div>
      )}
    </div>
  );
}

export default function ResultPanel({ result, loading, model, usedFallback, latencyMs }) {
  const [allCopied, setAllCopied] = useState(false);

  const handleCopyAll = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(result);
      setAllCopied(true);
      setTimeout(() => setAllCopied(false), 1800);
    } catch {}
  }, [result]);

  const handleExportMd = useCallback(() => {
    if (!result) return;
    const blob = new Blob([result], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "migration-output.md";
    a.click();
    URL.revokeObjectURL(url);
  }, [result]);

  if (loading) {
    return (
      <div className="card">
        <div className="card-header">
          <span className="card-title">☁️ Cloud Equivalent</span>
        </div>
        <div className="card-body">
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {[80, 100, 60, 90].map((w, i) => (
              <div key={i} className="skeleton-block" style={{ height: 52, width: `${w}%` }} />
            ))}
            <div style={{ marginTop: 8, color: "var(--text-tertiary)", fontSize: 12, textAlign: "center" }}>
              Converting with {model || "model"}…
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="result-placeholder">
        <div className="result-placeholder-icon">⚙️</div>
        Paste your Groovy script above and click <strong>Convert</strong>
        <br />to see the Jira Cloud equivalent here.
      </div>
    );
  }

  const sections = parseSections(result);

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title">☁️ Cloud Equivalent</span>
        <div className="model-info">
          {usedFallback && (
            <span className="pill pill-amber" title="Primary model hit rate limit; fast fallback used">
              ⚡ Fast model
            </span>
          )}
          {model && (
            <span className="pill pill-blue">{model.split("/").pop()}</span>
          )}
          {latencyMs && (
            <span className="pill pill-green">{(latencyMs / 1000).toFixed(1)}s</span>
          )}
          <button className="btn btn-ghost btn-sm" onClick={handleCopyAll}>
            {allCopied ? "✓ Copied" : "Copy all"}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={handleExportMd} title="Export as Markdown">
            ↓ .md
          </button>
        </div>
      </div>
      <div className="card-body">
        <div className="result-grid">
          {SECTION_DEFS.map((def, i) => (
            <Section
              key={def.key}
              def={def}
              content={sections[def.key]}
              defaultOpen={i === 0 || i === 1}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
