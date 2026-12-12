export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="9"
          className="fill-violet-600"
        />
        <path
          d="M16 7.5L23.5 14.5L16 24.5L8.5 14.5L16 7.5Z"
          stroke="white"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="15.5" r="2.5" className="fill-sky-300" />
      </svg>
      {!compact && (
        <span className="text-[17px] font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
          LumaDrop
        </span>
      )}
    </div>
  );
}
