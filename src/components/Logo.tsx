export function Logo({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--primary)" }} />
          <stop offset="1" style={{ stopColor: "var(--accent)" }} />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" stroke="url(#g)" strokeWidth="1.5" opacity="0.7" />
      <circle cx="32" cy="32" r="22" stroke="url(#g)" strokeWidth="0.8" opacity="0.35" />
      {/* Encruzilhada cross */}
      <path d="M32 6 L32 58" stroke="url(#g)" strokeWidth="2" strokeLinecap="round" />
      <path d="M6 32 L58 32" stroke="url(#g)" strokeWidth="2" strokeLinecap="round" />
      {/* diagonal subtle */}
      <path d="M14 14 L50 50 M50 14 L14 50" stroke="url(#g)" strokeWidth="0.7" opacity="0.35" />
      <circle cx="32" cy="32" r="3.4" fill="url(#g)" />
    </svg>
  );
}
