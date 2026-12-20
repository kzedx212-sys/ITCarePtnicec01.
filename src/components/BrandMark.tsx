interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 32 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="10"
        fill="url(#itcBg)"
        stroke="url(#itcStroke)"
        strokeWidth="1.5"
      />
      <path
        d="M12 20L17.5 14.5M17.5 14.5L21 18L28 11"
        stroke="#34d399"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 27H28"
        stroke="#a7f3d0"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      <path
        d="M15 22.5H25"
        stroke="#10b981"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <defs>
        <linearGradient id="itcBg" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0e2a20" />
          <stop offset="1" stopColor="#050d0a" />
        </linearGradient>
        <linearGradient id="itcStroke" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34d399" stopOpacity="0.9" />
          <stop offset="1" stopColor="#059669" stopOpacity="0.3" />
        </linearGradient>
      </defs>
    </svg>
  );
}
