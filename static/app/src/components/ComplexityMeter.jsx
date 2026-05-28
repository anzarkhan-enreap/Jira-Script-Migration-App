// static/app/src/components/ComplexityMeter.jsx
import React, { useState, useEffect } from "react";

const BAND_STYLES = {
  Simple: { bg: "#ecfdf5", border: "#a7f3d0", text: "#065f46" },
  Low: { bg: "#ecfeff", border: "#a5f3fc", text: "#164e63" },
  Moderate: { bg: "#fffbeb", border: "#fde68a", text: "#92400e" },
  Complex: { bg: "#fff7ed", border: "#fed7aa", text: "#9a3412" },
  Critical: { bg: "#fef2f2", border: "#fecaca", text: "#991b1b" },
};

const DARK_BAND_STYLES = {
  Simple: { bg: "#0d2a1e", border: "#134d35", text: "#34d399" },
  Low: { bg: "#0c2a32", border: "#164e63", text: "#22d3ee" },
  Moderate: { bg: "#2a2210", border: "#4a3800", text: "#fbbf24" },
  Complex: { bg: "#2a1a0a", border: "#4a2800", text: "#fb923c" },
  Critical: { bg: "#2a1010", border: "#4a1515", text: "#f87171" },
};

function MeterBar({ score, color }) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setWidth(score), 80);
    return () => clearTimeout(t);
  }, [score]);

  return (
    <div
      style={{
        height: 8,
        background: "var(--border)",
        borderRadius: 4,
        overflow: "hidden",
        flex: 1,
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${width}%`,
          background: color,
          borderRadius: 4,
          transition: "width 0.6s cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      />
    </div>
  );
}

function FactorRow({ factor }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 10,
        padding: "7px 0",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      <div
        style={{
          minWidth: 32,
          height: 20,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--accent-subtle)",
          border: "1px solid var(--accent-border)",
          borderRadius: 4,
          fontSize: 10,
          fontWeight: 600,
          color: "var(--accent)",
          fontFamily: "var(--font-mono)",
          flexShrink: 0,
        }}
      >
        +{factor.points}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: "var(--text-primary)",
          }}
        >
          {factor.label}
          {factor.count > 1 && (
            <span
              style={{
                marginLeft: 6,
                fontSize: 10,
                color: "var(--text-tertiary)",
                fontFamily: "var(--font-mono)",
              }}
            >
              x{factor.count}
            </span>
          )}
        </div>
        <div
          style={{ fontSize: 11, color: "var(--text-tertiary)", marginTop: 1 }}
        >
          {factor.description}
        </div>
      </div>
    </div>
  );
}

export default function ComplexityMeter({ complexity }) {
  const [expanded, setExpanded] = useState(false);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const check = () =>
      setIsDark(document.documentElement.getAttribute("data-theme") === "dark");
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  if (!complexity) return null;

  const { score, label, hours, color, factors } = complexity;
  const bandStyle = isDark ? DARK_BAND_STYLES[label] : BAND_STYLES[label];

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title">📊 Migration Complexity</span>
        <span style={{ fontSize: 11, color: "var(--text-tertiary)" }}>
          Presales estimate
        </span>
      </div>
      <div className="card-body" style={{ paddingBottom: expanded ? 8 : 18 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            marginBottom: 14,
          }}
        >
          {/* Score badge */}
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 10,
              background: bandStyle.bg,
              border: `1.5px solid ${bandStyle.border}`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <span
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: bandStyle.text,
                lineHeight: 1,
                fontFamily: "var(--font-mono)",
              }}
            >
              {score}
            </span>
            <span
              style={{
                fontSize: 9,
                color: bandStyle.text,
                opacity: 0.7,
                marginTop: 1,
              }}
            >
              / 100
            </span>
          </div>

          {/* Meter + labels */}
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              gap: 7,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: bandStyle.text,
                  background: bandStyle.bg,
                  border: `1px solid ${bandStyle.border}`,
                  padding: "2px 10px",
                  borderRadius: 20,
                }}
              >
                {label}
              </span>
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 700,
                  color: "var(--text-primary)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {hours}
              </span>
            </div>
            <MeterBar score={score} color={color} />
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 10,
                color: "var(--text-tertiary)",
                fontFamily: "var(--font-mono)",
              }}
            >
              <span>Simple · 1</span>
              <span>Critical · 100</span>
            </div>
          </div>
        </div>

        {/* Factor breakdown */}
        {factors.length > 0 && (
          <>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setExpanded((e) => !e)}
              style={{
                width: "100%",
                justifyContent: "space-between",
                marginBottom: expanded ? 12 : 0,
              }}
            >
              <span>
                {factors.length} factor{factors.length !== 1 ? "s" : ""}{" "}
                detected
              </span>
              <span style={{ fontSize: 11, color: "var(--text-tertiary)" }}>
                {expanded ? "▲ Hide" : "▼ Show breakdown"}
              </span>
            </button>
            {expanded && (
              <div
                style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}
              >
                {factors.map((f) => (
                  <FactorRow key={f.id} factor={f} />
                ))}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    paddingTop: 8,
                    fontSize: 11,
                    color: "var(--text-tertiary)",
                    fontFamily: "var(--font-mono)",
                  }}
                >
                  Raw: {complexity.totalRaw} → score: {score}/100
                </div>
              </div>
            )}
          </>
        )}

        {factors.length === 0 && (
          <div
            style={{
              fontSize: 12,
              color: "var(--text-tertiary)",
              textAlign: "center",
              paddingTop: 4,
            }}
          >
            No complexity factors detected — straightforward migration.
          </div>
        )}
      </div>
    </div>
  );
}
