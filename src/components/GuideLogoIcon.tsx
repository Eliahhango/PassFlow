export function GuideLogoIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Architectural Pass/Chat Frame with QR Finder Corners */}
      <path
        d="M5 3.5H9.5M5 3.5C4.17 3.5 3.5 4.17 3.5 5V9.5M19 3.5H14.5M19 3.5C19.83 3.5 20.5 4.17 20.5 5V9.5M5 20.5H9.5M5 20.5C4.17 20.5 3.5 19.83 3.5 19V14.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Directional Guide Diamond / Ticket Core */}
      <path
        d="M12 7.25L15.25 12L12 16.75L8.75 12L12 7.25Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      {/* Conversational Anchor Dot */}
      <rect x="16.25" y="16.25" width="3.5" height="3.5" rx="1" fill="currentColor" />
    </svg>
  );
}
