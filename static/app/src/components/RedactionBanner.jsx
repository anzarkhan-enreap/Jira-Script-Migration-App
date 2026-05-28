// static/app/src/components/RedactionBanner.jsx
import React, { useState } from "react";

const LABEL_DESCRIPTIONS = {
  PRIVATE_KEY: "PEM private key block",
  AWS_ACCESS_KEY_ID: "AWS access key ID",
  AWS_SECRET_KEY: "AWS secret access key",
  JWT_TOKEN: "JWT token",
  BEARER_TOKEN: "Bearer token value",
  BASIC_AUTH_CREDENTIALS: "Basic auth credentials",
  URL_CREDENTIALS: "URL-embedded password",
  DB_PASSWORD: "Database password",
  HARDCODED_CREDENTIAL: "Hardcoded credential",
  API_KEY: "API key (header value)",
  API_TOKEN: "High-entropy token / secret",
};

export default function RedactionBanner({ redactions, redactionCount }) {
  const [expanded, setExpanded] = useState(false);

  if (!redactionCount) return null;

  return (
    <div
      className="status-banner warning"
      style={{ flexDirection: "column", alignItems: "flex-start", gap: 6 }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
        }}
      >
        <span>
          <strong>
            ⚠ {redactionCount} sensitive value{redactionCount > 1 ? "s" : ""}{" "}
            redacted
          </strong>{" "}
          — replaced with placeholders before sending to the model.
        </span>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => setExpanded((e) => !e)}
          style={{ flexShrink: 0 }}
        >
          {expanded ? "Hide" : "Details"}
        </button>
      </div>

      {expanded && (
        <ul
          style={{
            margin: "4px 0 0 2px",
            padding: 0,
            listStyle: "none",
            fontSize: 12,
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          {redactions.map((r, i) => (
            <li
              key={i}
              style={{ display: "flex", gap: 8, alignItems: "baseline" }}
            >
              <code
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 11,
                  color: "var(--amber)",
                  background: "var(--amber-subtle)",
                  padding: "1px 5px",
                  borderRadius: 4,
                }}
              >
                {r.placeholder}
              </code>
              <span style={{ color: "var(--text-secondary)" }}>
                {r.count}×{" "}
                {LABEL_DESCRIPTIONS[r.label] ??
                  r.label.toLowerCase().replace(/_/g, " ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
