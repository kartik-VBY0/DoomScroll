const PATHS = {
  home: <path d="M3.5 10.6 12 3.75l8.5 6.85V19a1.75 1.75 0 0 1-1.75 1.75h-3.5V14.5h-6.5v6.25h-3.5A1.75 1.75 0 0 1 3.5 19z" />,
  homeFill: (
    <path
      d="M3.5 10.6 12 3.75l8.5 6.85V19a1.75 1.75 0 0 1-1.75 1.75h-3.5V14.5h-6.5v6.25h-3.5A1.75 1.75 0 0 1 3.5 19z"
      fill="currentColor"
    />
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.75" />
      <path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8z" />
    </>
  ),
  compassFill: (
    <>
      <circle cx="12" cy="12" r="8.75" />
      <path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8z" fill="currentColor" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.75" />
      <path d="m20 20-4.2-4.2" />
    </>
  ),
  plus: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  plusFill: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="currentColor" />
      <path d="M12 8v8M8 12h8" stroke="#fff" />
    </>
  ),
  reels: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <path d="M3.5 8.5h17M9 3.5l2.5 5M14.5 3.5l2.5 5" />
      <path d="m10.5 11.75 4 2.25-4 2.25z" fill="currentColor" />
    </>
  ),
  heart: (
    <path d="M12 20.25c-.3 0-.59-.11-.81-.31l-7.2-6.63A5.4 5.4 0 0 1 12 4.5a5.4 5.4 0 0 1 8.01 8.81l-7.2 6.63c-.22.2-.51.31-.81.31Z" />
  ),
  heartFill: (
    <path
      d="M12 20.25c-.3 0-.59-.11-.81-.31l-7.2-6.63A5.4 5.4 0 0 1 12 4.5a5.4 5.4 0 0 1 8.01 8.81l-7.2 6.63c-.22.2-.51.31-.81.31Z"
      fill="currentColor"
    />
  ),
  comment: <path d="M20.5 11.6a8.4 8.4 0 0 1-12.2 7.5L3.5 20.5l1.4-4.6a8.4 8.4 0 1 1 15.6-4.3Z" />,
  bookmark: <path d="M18.5 20.5 12 15.6l-6.5 4.9V5.25A1.75 1.75 0 0 1 7.25 3.5h9.5a1.75 1.75 0 0 1 1.75 1.75z" />,
  bookmarkFill: (
    <path
      d="M18.5 20.5 12 15.6l-6.5 4.9V5.25A1.75 1.75 0 0 1 7.25 3.5h9.5a1.75 1.75 0 0 1 1.75 1.75z"
      fill="currentColor"
    />
  ),
  send: <path d="M21 3.5 10.2 13.8M21 3.5l-6.6 17-4.2-6.7-6.7-4.2z" />,
  more: (
    <>
      <circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  volume: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" />
    </>
  ),
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  pause: (
    <>
      <rect x="6.5" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  back: <path d="M15 5 8 12l7 7" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  logout: (
    <>
      <path d="M14 4.5h3.75A1.75 1.75 0 0 1 19.5 6.25v11.5a1.75 1.75 0 0 1-1.75 1.75H14" />
      <path d="M10 8l-4 4 4 4M6 12h10" />
    </>
  ),
  download: <path d="M12 4.5v10.5m0 0 4-4m-4 4-4-4M5 19.5h14" />,
  trash: (
    <>
      <path d="M4.5 7h15M9.5 7V4.75h5V7M6.5 7l.8 12.25a1.5 1.5 0 0 0 1.5 1.25h6.4a1.5 1.5 0 0 0 1.5-1.25L17.5 7" />
    </>
  ),
  link: (
    <>
      <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.66 0l-3 3A4 4 0 0 0 11 18.66l1-1" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  grid: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="M9.2 3.5v17M14.8 3.5v17M3.5 12h17" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15.5V4.5m0 0-4 4m4-4 4 4" />
      <path d="M4.5 14.5v3.25a1.75 1.75 0 0 0 1.75 1.75h11.5a1.75 1.75 0 0 0 1.75-1.75V14.5" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  sparkle: <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7-5.6-1.9L10.1 9z" />,
  hash: <path d="M9.5 3.5 7.5 20.5M16.5 3.5l-2 17M4.5 8.5h16M3.5 15.5h16" />,
  camera: (
    <>
      <path d="M4.5 8.25A1.75 1.75 0 0 1 6.25 6.5h1.9l1.35-2h5l1.35 2h1.9a1.75 1.75 0 0 1 1.75 1.75v9.5a1.75 1.75 0 0 1-1.75 1.75H6.25A1.75 1.75 0 0 1 4.5 17.75z" />
      <circle cx="12" cy="12.75" r="3.5" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
};

export default function Icon({ name, size = 24, strokeWidth = 1.8, className, title, style }) {
  const content = PATHS[name];
  if (!content) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title ? <title>{title}</title> : null}
      {content}
    </svg>
  );
}
