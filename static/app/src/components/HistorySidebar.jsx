// HistorySidebar.jsx
import React, { useState } from "react";
import { invoke } from "@forge/bridge";

function formatTime(iso) {
  try {
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now - d;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString();
  } catch {
    return "";
  }
}

const TYPE_EMOJI = {
  Listener: "👂",
  Behaviour: "🎨",
  "Workflow Function": "⚙️",
  "Custom Field": "🗂️",
  "Script Console": "🖥️",
};

export default function HistorySidebar({ history, activeId, onSelect, onDelete, onClearAll, loading }) {
  const [confirmClear, setConfirmClear] = useState(false);

  const handleClearAll = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    onClearAll();
    setConfirmClear(false);
  };

  return (
    <aside className="history-sidebar">
      <div className="sidebar-header">
        <span className="sidebar-title">History</span>
        <div style={{ display: "flex", gap: 6 }}>
          {history.length > 0 && (
            <button
              className="btn btn-sm btn-danger-ghost"
              onClick={handleClearAll}
              title={confirmClear ? "Click again to confirm" : "Clear all history"}
            >
              {confirmClear ? "Sure?" : "Clear"}
            </button>
          )}
        </div>
      </div>

      <div className="sidebar-list">
        {loading && (
          <div style={{ padding: "16px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
            {[1, 2, 3].map(i => (
              <div key={i} className="skeleton-block" style={{ height: 48, borderRadius: 8 }} />
            ))}
          </div>
        )}

        {!loading && history.length === 0 && (
          <div className="sidebar-empty">
            <div className="sidebar-empty-icon">🕓</div>
            No conversions yet.
            <br />
            Your history will appear here.
          </div>
        )}

        {!loading && history.map((entry) => (
          <div
            key={entry.id}
            className={`history-entry ${activeId === entry.id ? "active" : ""}`}
            onClick={() => onSelect(entry)}
          >
            <div className="history-entry-name">
              {TYPE_EMOJI[entry.scriptType] || "📄"} {entry.filename}
            </div>
            <div className="history-entry-meta">
              <span className="pill pill-blue" style={{ fontSize: 10, padding: "1px 6px" }}>
                {entry.scriptType}
              </span>
              <span className="history-entry-time">{formatTime(entry.timestamp)}</span>
            </div>
            <button
              className="history-entry-delete"
              onClick={(e) => { e.stopPropagation(); onDelete(entry.id); }}
              title="Delete entry"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      {history.length > 0 && (
        <div style={{
          padding: "10px 14px",
          borderTop: "1px solid var(--border)",
          fontSize: 11,
          color: "var(--text-tertiary)",
          flexShrink: 0
        }}>
          {history.length} / 20 entries
        </div>
      )}
    </aside>
  );
}
