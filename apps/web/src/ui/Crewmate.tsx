import { COLORS, DARK_COLORS } from '../game/types';

interface Props {
  color: string;
  size?: number;
  dead?: boolean;
  className?: string;
  hat?: boolean;
}

/** The crewmate shape, drawn in SVG so it stays sharp at every size. */
export function Crewmate({ color, size = 48, dead = false, className = '', hat = false }: Props) {
  const main = COLORS[color] ?? '#c9d4e6';
  const dark = DARK_COLORS[color] ?? '#7d8a9e';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`crewmate ${dead ? 'dead' : ''} ${className}`}
      aria-hidden
    >
      <ellipse cx="34" cy="59" rx="18" ry="3.6" fill="#000" opacity="0.35" />
      <path d="M20 14h24a14 14 0 0 1 14 14v16a10 10 0 0 1-10 10h-2v3a3 3 0 0 1-6 0v-3h-6v3a3 3 0 0 1-6 0v-3h-2a10 10 0 0 1-10-10V28a14 14 0 0 1 14-14z" fill={main} />
      <rect x="6" y="26" width="12" height="20" rx="6" fill={dark} />
      <rect x="12" y="30" width="7" height="12" rx="3.5" fill={main} opacity="0.25" />
      <rect x="26" y="21" width="30" height="17" rx="8.5" fill="#b9e5ff" />
      <rect x="28" y="23" width="16" height="13" rx="6.5" fill="#e9f8ff" opacity="0.7" />
      <path d="M48 26c3 1 4 3 4 5" stroke="#7fb4cf" strokeWidth="2" strokeLinecap="round" fill="none" />
      {hat && (
        <g>
          <path d="M20 14c0-6 6-10 12-10s12 4 12 10z" fill="#ffd447" />
          <rect x="16" y="12" width="32" height="5" rx="2.5" fill="#e5b52e" />
        </g>
      )}
      {dead && <path d="M27 28l10 10M37 28l-10 10" stroke="#1a2230" strokeWidth="3" strokeLinecap="round" />}
    </svg>
  );
}
