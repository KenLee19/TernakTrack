import React from "react";

export default function BrandMark({ className = "" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g transform="rotate(-3 32 32)" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M26 15 C23 11 26 7 29.2 9.4 C29.5 5 35.5 5 35.8 9.4 C39 7 42 11 39 15 Z"
          fill="#D9534F"
          stroke="#40382E"
          strokeWidth="2.2"
        />
        <ellipse
          cx="32"
          cy="26"
          rx="16.5"
          ry="15.5"
          fill="#F2C14E"
          stroke="#40382E"
          strokeWidth="2.4"
        />
        <ellipse cx="20.5" cy="32.5" rx="3.2" ry="1.8" fill="#E5948C" opacity="0.55" />
        <ellipse cx="43.5" cy="32" rx="3.2" ry="1.8" fill="#E5948C" opacity="0.55" />
        <circle cx="26" cy="26.5" r="2.2" fill="#2C261F" />
        <circle cx="38" cy="26" r="2.2" fill="#2C261F" />
        <circle cx="26.7" cy="25.7" r="0.75" fill="#FFFFFF" />
        <circle cx="38.7" cy="25.2" r="0.75" fill="#FFFFFF" />
        <path
          d="M28.8 31.2 Q32 29.5 35.2 31.2 Q34 35.4 32 36.6 Q30 35.4 28.8 31.2 Z"
          fill="#E08A2E"
          stroke="#40382E"
          strokeWidth="1.7"
        />
        <path
          d="M15 41 L20 36.5 L24.5 41 L29.5 36 L34.5 41 L39.5 36 L44.5 41 L49 37.5 C53.5 44 50.5 56.5 32 56.5 C13.5 56.5 10.5 44 15 41 Z"
          fill="#FDF6E7"
          stroke="#40382E"
          strokeWidth="2.4"
        />
      </g>
    </svg>
  );
}
