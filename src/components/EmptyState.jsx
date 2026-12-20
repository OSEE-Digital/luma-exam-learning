import React from "react";
import "../empty-state.css";

export default function EmptyState({ title, hint, compact = false }) {
  return (
    <div
      className={compact ? "empty-state compact" : "empty-state"}
      role="status"
    >
      <div className="empty-art" aria-hidden="true">
        <svg
          viewBox="0 0 120 96"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <ellipse cx="60" cy="84" rx="42" ry="6" fill="#f4e6d8" />
          <rect
            x="30"
            y="30"
            width="60"
            height="44"
            rx="8"
            fill="#fcf6ef"
            stroke="#dfd0c0"
            strokeWidth="2"
          />
          <rect
            x="42"
            y="20"
            width="36"
            height="30"
            rx="4"
            fill="#fff"
            stroke="#dfd0c0"
            strokeWidth="2"
          />
          <line
            x1="49"
            y1="28"
            x2="71"
            y2="28"
            stroke="#e6d7c8"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="49"
            y1="34"
            x2="67"
            y2="34"
            stroke="#e6d7c8"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="49"
            y1="40"
            x2="63"
            y2="40"
            stroke="#e6d7c8"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle
            cx="80"
            cy="60"
            r="12"
            fill="#fff"
            stroke="#fc7519"
            strokeWidth="3"
          />
          <line
            x1="88"
            y1="68"
            x2="96"
            y2="76"
            stroke="#fc7519"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <p className="empty-title">{title}</p>
      {hint && <p className="empty-hint">{hint}</p>}
    </div>
  );
}
