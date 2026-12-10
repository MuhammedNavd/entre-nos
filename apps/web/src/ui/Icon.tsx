import type { ReactNode } from 'react';

export type IconName =
  | 'play'
  | 'users'
  | 'book'
  | 'map'
  | 'wrench'
  | 'alert'
  | 'bell'
  | 'knife'
  | 'vent'
  | 'bolt'
  | 'check'
  | 'close'
  | 'arrowLeft'
  | 'arrowRight'
  | 'sound'
  | 'soundOff'
  | 'leave'
  | 'lock'
  | 'flame'
  | 'eye'
  | 'radio'
  | 'skull'
  | 'settings'
  | 'copy'
  | 'refresh'
  | 'shield';

const PATHS: Record<IconName, ReactNode> = {
  play: <path d="M8 5.5v13l11-6.5z" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M2.8 19a6.2 6.2 0 0 1 12.4 0" />
      <circle cx="17" cy="9.5" r="2.4" />
      <path d="M16 15.2a5 5 0 0 1 5.2 4.3" />
    </>
  ),
  book: (
    <>
      <path d="M4 4.5h6.5A3 3 0 0 1 14 7.5V20a3 3 0 0 0-3-3H4z" />
      <path d="M20 4.5h-3.5A3 3 0 0 0 14 7.5V20a3 3 0 0 1 3-3h3z" />
    </>
  ),
  map: (
    <>
      <path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5z" />
      <path d="M9 4v13M15 6.5v13" />
    </>
  ),
  wrench: (
    <path d="M14.5 6.2a4.6 4.6 0 0 0-6 5.9L3.8 16.8a2 2 0 1 0 3.4 3.4l4.7-4.7a4.6 4.6 0 0 0 5.9-6l-3 3-2.6-.7-.7-2.6z" />
  ),
  alert: (
    <>
      <path d="M12 3.5 2.5 20h19z" />
      <path d="M12 9v4.5M12 17h.01" />
    </>
  ),
  bell: (
    <>
      <path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6z" />
      <path d="M10 20a2.2 2.2 0 0 0 4 0" />
    </>
  ),
  knife: (
    <>
      <path d="M4 20 15 9M14 4l6 6-9 4z" />
      <path d="M3.5 15.5 8 20" />
    </>
  ),
  vent: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M6 9h12M6 12h12M6 15h12" />
    </>
  ),
  bolt: <path d="M13 2 5 13.5h6L10.5 22 19 10h-6z" />,
  check: <path d="M4 12.5 9.5 18 20 6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  arrowLeft: <path d="M14.5 5 7.5 12l7 7M7.5 12H21" />,
  arrowRight: <path d="M9.5 5l7 7-7 7M16.5 12H3" />,
  sound: (
    <>
      <path d="M4 9.5h3L12 5v14L7 14.5H4z" />
      <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" />
    </>
  ),
  soundOff: (
    <>
      <path d="M4 9.5h3L12 5v14L7 14.5H4z" />
      <path d="M16 9l5 6M21 9l-5 6" />
    </>
  ),
  leave: (
    <>
      <path d="M14 4H5v16h9" />
      <path d="M11 12h10M18 8.5 21.5 12 18 15.5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10" />
    </>
  ),
  flame: <path d="M12 2.5c3 4 6 6.2 6 10.2a6 6 0 0 1-12 0c0-2.4 1-4.2 3-6 .2 2 1 3.2 2 4 0-2.6.4-5.4 1-8.2z" />,
  eye: (
    <>
      <path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  radio: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="3" />
      <path d="M8 7V4M8 14h.01M12 14h5" />
    </>
  ),
  skull: (
    <>
      <path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 5 4 6v3h8v-3c2.5-1 4-3 4-6a8 8 0 0 0-8-8z" />
      <circle cx="9" cy="11" r="1.4" />
      <circle cx="15" cy="11" r="1.4" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M18.8 5.2l-2.1 2.1M7.3 16.7l-2.1 2.1" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-1.5 5.5" />
      <path d="M20 4v7h-7" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 4.5 6v6c0 4.5 3 7.8 7.5 9 4.5-1.2 7.5-4.5 7.5-9V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
};

interface Props {
  name: IconName;
  size?: number;
  className?: string;
}

export function Icon({ name, size = 20, className = '' }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`icon ${className}`}
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  );
}
