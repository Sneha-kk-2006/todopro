import { useId } from 'react';

export function LogoMark({ size = 54 }: { size?: number }) {
  return (
    <span className="logo-mark" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 32 32" width={size * 0.58} height={size * 0.58} fill="none">
        <path
          d="M7 16.8 13.2 23 25.5 9.5"
          stroke="white"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function AlertBellArt({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      className={className}
      viewBox="0 0 72 72"
      width="72"
      height="72"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bell-${id}`} x1="30" y1="16" x2="60" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f5757c" />
          <stop offset="1" stopColor="#d43f55" />
        </linearGradient>
      </defs>
      <path d="M17.5 17.5 11.5 11.5" stroke="#ee5260" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M13 29 5 25.8" stroke="#ee5260" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M24 10.5 21 4.5" stroke="#ee5260" strokeWidth="3.6" strokeLinecap="round" />
      <rect x="41.5" y="10" width="7" height="8.5" rx="3.5" fill="#c9344b" />
      <path
        d="M45 16.5c-10.4 0-17.8 7.4-17.8 17.6 0 6.5-1.6 10.6-3.8 13.8-1.4 2.1.1 5.1 2.7 5.1h37.8c2.6 0 4.1-3 2.7-5.1-2.2-3.2-3.8-7.3-3.8-13.8 0-10.2-7.4-17.6-17.8-17.6Z"
        fill={`url(#bell-${id})`}
      />
      <path d="M38 55.5a7.2 7.2 0 0 0 14 0H38Z" fill="#c5334a" />
      <ellipse
        cx="37"
        cy="33"
        rx="3.2"
        ry="7"
        transform="rotate(22 37 33)"
        fill="white"
        fillOpacity=".24"
      />
    </svg>
  );
}

export function MotivationIllustration() {
  return (
    <svg
      className="motivation-art"
      viewBox="0 0 240 206"
      width="236"
      height="202"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mot-blob" x1="28" y1="86" x2="128" y2="184" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f1edff" />
          <stop offset="1" stopColor="#e4dcff" />
        </linearGradient>
        <linearGradient id="mot-body" x1="86" y1="62" x2="190" y2="162" gradientUnits="userSpaceOnUse">
          <stop stopColor="#faf8ff" />
          <stop offset="1" stopColor="#e7dfff" />
        </linearGradient>
        <linearGradient id="mot-stroke" x1="82" y1="60" x2="196" y2="164" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9d8cff" />
          <stop offset="1" stopColor="#6b56e8" />
        </linearGradient>
        <linearGradient id="mot-check" x1="110" y1="92" x2="164" y2="134" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8a76fb" />
          <stop offset="1" stopColor="#5c46de" />
        </linearGradient>
        <clipPath id="mot-clip">
          <rect x="82" y="58" width="112" height="102" rx="20" />
        </clipPath>
      </defs>

      <circle cx="66" cy="128" r="52" fill="url(#mot-blob)" />
      <circle cx="98" cy="64" r="34" fill="#f2eeff" />
      <ellipse cx="172" cy="163" rx="54" ry="29" fill="#e9e2ff" opacity=".85" />
      <circle cx="37" cy="57" r="5" fill="#dcd2ff" />
      <circle cx="205" cy="121" r="4.5" fill="#d8ceff" />
      <circle cx="52" cy="189" r="3" fill="#cfc4fc" />
      <circle cx="201" cy="184" r="3.5" fill="#d5cafd" />

      <g transform="rotate(-8 128 108)">
        <rect x="108" y="43" width="9" height="28" rx="4.5" fill="#5742d4" />
        <rect x="156" y="43" width="9" height="28" rx="4.5" fill="#5742d4" />
        <rect x="82" y="58" width="112" height="102" rx="20" fill="url(#mot-body)" />
        <g clipPath="url(#mot-clip)">
          <rect x="82" y="58" width="112" height="25" fill="#d9cefd" opacity=".72" />
          <path d="M82 84h112" stroke="#c9bcf9" strokeWidth="3" />
        </g>
        <rect
          x="82"
          y="58"
          width="112"
          height="102"
          rx="20"
          stroke="url(#mot-stroke)"
          strokeWidth="7"
        />
        <rect x="118" y="52" width="8" height="14" rx="4" fill="#ffffff" opacity=".38" />
        <rect x="166" y="52" width="8" height="14" rx="4" fill="#ffffff" opacity=".38" />
        <path
          d="m112 111 17 18 33-39"
          stroke="url(#mot-check)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      <path d="M201 66 216 51" stroke="#816df4" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M210 85 229 81" stroke="#816df4" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M191 48 198 34" stroke="#816df4" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}
