// Line icons (24-unit grid, drawn with currentColor), in place of emoji.
// Decorative by default: the button or text next to them carries the meaning.

const P = {
  mic: 'M9 5.5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 11a7 7 0 0 0 14 0 M12 18v3.5',
  stop: 'M7 7h10v10H7z',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  down: 'M6 9l6 6 6-6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  edit: 'M4 20h4L19 9l-4-4L4 16z',
  speaker: 'M4 9.5h4l5-4v13l-5-4H4z M16.5 8.5a5 5 0 0 1 0 7 M19 6a8.5 8.5 0 0 1 0 12',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  share: 'M12 3v12 M7 8l5-5 5 5 M5 14v6h14v-6',
  calendar: 'M3.5 5h17v15.5h-17z M3.5 10h17 M8 3v4 M16 3v4',
  mail: 'M3 5.5h18v13H3z M3.5 6l8.5 7 8.5-7',
  rule: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 13h7 M9 17h5',
  search: 'M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z M16 16l4.5 4.5',
  lock: 'M5 11h14v10H5z M8 11V8a4 4 0 0 1 8 0v3',
  play: 'M8 5.5l11 6.5-11 6.5z',
  folder: 'M3 6.5h6l2 2h10v10.5H3z',
  clock: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17z M12 7.5V12l3 2',
  external: 'M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
  help: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17z M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6 M12 17h.01',
  alert: 'M12 3.5l9.5 16.5h-19z M12 10v4.5 M12 17.5h.01',
  forward: 'M4 6l8 6-8 6z M12 6l8 6-8 6z',
  favour: 'M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19z M7.5 12.3l3 3 6-6.3',
};

export default function Icon({ name, size = 20, stroke = 2, className = '', style }) {
  const d = P[name];
  if (!d) return null;
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={style}
    >
      {d.split(' M').map((seg, i) => (
        <path key={i} d={i ? 'M' + seg : seg} />
      ))}
    </svg>
  );
}
