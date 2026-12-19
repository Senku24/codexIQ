/** Small stroked icons. Each one depicts its label. Decorative unless given a title. */
type P = { className?: string };
const base = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
};

export const ChatIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.3A8 8 0 1 1 21 12Z" />
  </svg>
);
export const SearchIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </svg>
);
export const ShieldIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="M12 3 4.5 6v5.5c0 4.5 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5 7.5-9.5V6L12 3Z" />
    <path d="m9 12 2.2 2.2L15.5 10" />
  </svg>
);
export const TrashIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5A2 2 0 0 0 9 21h6a2 2 0 0 0 2-1.5L18 7M9 7V4h6v3" />
  </svg>
);
export const MinimizeIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="M5 12h14" />
  </svg>
);
export const CloseIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);
export const ExpandIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="M4 14v6h6M20 10V4h-6M4 20l6-6M20 4l-6 6" />
  </svg>
);

export const ChevronIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const LayersIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="m12 3 9 5-9 5-9-5 9-5Z" />
    <path d="m3 13 9 5 9-5" />
  </svg>
);
export const RouteIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <circle cx="6" cy="6" r="2.2" />
    <circle cx="18" cy="18" r="2.2" />
    <path d="M8.2 6H14a3 3 0 0 1 0 6h-4a3 3 0 0 0 0 6h5.8" />
  </svg>
);
export const GridIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <rect x="4" y="4" width="7" height="9" rx="1.5" />
    <rect x="13" y="4" width="7" height="5" rx="1.5" />
    <rect x="13" y="11" width="7" height="9" rx="1.5" />
    <rect x="4" y="15" width="7" height="5" rx="1.5" />
  </svg>
);
export const GraphIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <circle cx="6" cy="6" r="2.2" />
    <circle cx="18" cy="8" r="2.2" />
    <circle cx="11" cy="18" r="2.2" />
    <path d="M8 6.4 15.9 7.6M7 8l3 8M16.6 10 12.6 16.2" />
  </svg>
);
export const PlugIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8ZM12 16v5" />
  </svg>
);
export const FolderIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
  </svg>
);
export const FileTextIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
    <path d="M14 3v5h5M9 13h6M9 17h6" />
  </svg>
);
export const ArrowLeftIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);
export const ExternalIcon = (p: P) => (
  <svg {...base} className={p.className}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);
