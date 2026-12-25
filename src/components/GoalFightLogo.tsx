interface Props {
  compact?: boolean;
}

export function GoalFightLogo({ compact = false }: Props) {
  if (compact) {
    return (
      <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
        <svg
          width="32"
          height="32"
          viewBox="0 0 48 48"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <polygon
            points="24,2 44,12 40,38 24,46 8,38 4,12"
            fill="#111827"
            stroke="#f59e0b"
            strokeWidth="3"
          />
          <circle cx="24" cy="24" r="10" stroke="#f8fafc" strokeWidth="2.5" />
          <polygon points="24,16 29,21 27,28 21,28 19,21" fill="#f59e0b" />
          <path d="M12 10L20 18M36 10L28 18" stroke="#ea580c" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <span className="font-display text-2xl font-extrabold tracking-tight text-white">
          GOAL <span className="text-amber-400">FIGHT</span>
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <svg
        width="88"
        height="88"
        viewBox="0 0 96 96"
        fill="none"
        aria-hidden="true"
        className="drop-shadow-lg"
      >
        <defs>
          <linearGradient id="gfShield" x1="12" y1="8" x2="84" y2="88" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#090d16" />
          </linearGradient>
          <linearGradient id="gfGold" x1="16" y1="8" x2="80" y2="84" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#ea580c" />
          </linearGradient>
        </defs>
        <polygon
          points="48,4 86,20 80,68 48,92 16,68 10,20"
          fill="url(#gfShield)"
          stroke="url(#gfGold)"
          strokeWidth="4"
        />
        <path
          d="M24 24L40 40M72 24L56 40"
          stroke="#ef4444"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <circle cx="48" cy="48" r="21" stroke="#f8fafc" strokeWidth="3.5" fill="#0f172a" />
        <polygon points="48,33 59,41 55,55 41,55 37,41" fill="#f59e0b" />
        <path d="M48 27V33M66 43L59 41M60 64L55 55M36 64L41 55M30 43L37 41" stroke="#f8fafc" strokeWidth="2.5" />
      </svg>
      <h1 className="font-display text-6xl sm:text-7xl font-extrabold tracking-tight text-white leading-none text-center">
        GOAL <span className="text-amber-400">FIGHT</span>
      </h1>
    </div>
  );
}
