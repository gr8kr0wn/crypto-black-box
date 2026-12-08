// Stroke icons (24px grid, 1.75 stroke) so the nav reads crisp on every screen.
type P = { className?: string };
const base = { fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24" };

export const IconHome = ({ className }: P) => (
  <svg {...base} className={className}><path d="M3.5 10.5 12 3.5l8.5 7" /><path d="M5.5 9v10.5h13V9" /><path d="M10 19.5v-5h4v5" /></svg>
);
export const IconRadar = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><path d="M12 12 18 6" /><circle cx="16.5" cy="9.5" r="1" fill="currentColor" stroke="none" /></svg>
);
export const IconSearch = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /><path d="M8.5 11h5M11 8.5v5" /></svg>
);
export const IconLinks = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="6" cy="7" r="2.5" /><circle cx="18" cy="7" r="2.5" /><circle cx="12" cy="18" r="2.5" /><path d="M8.3 8.2 10.8 16M15.7 8.2 13.2 16M8.5 7h7" /></svg>
);
export const IconReports = ({ className }: P) => (
  <svg {...base} className={className}><path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4" /><path d="M9 12.5h6M9 16h4" /></svg>
);
export const IconSpark = ({ className }: P) => (
  <svg {...base} className={className}><path d="M12 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5Z" /><path d="M18.5 16v4M16.5 18h4" /></svg>
);
export const IconWallet = ({ className }: P) => (
  <svg {...base} className={className}><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" /><rect x="4" y="7.5" width="16" height="12" rx="2.5" /><path d="M15.5 13.5h1.5" /></svg>
);
