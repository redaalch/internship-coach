const paths = {
  bookmark: "M6 3h12v18l-6-4-6 4z",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7 7-7-7 7-7",
  plus: "M5 12h14M12 5v14",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.15",
  file: "M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6",
  work: "M3 6h18v15H3zM8 6V3h8v3M3 11l9 2 9-2M12 12v3",
  team: "M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4a4 4 0 0 1 0 7m1 3a5 5 0 0 1 3 5",
  learning: "M2 9l10-5 10 5-10 5zM6 11v6q6 4 12 0v-6m4-2v7",
  link: "M10 14a5 5 0 0 1 0-7l3-3a5 5 0 0 1 7 7l-3 3m-7-4-6 6m10-6a5 5 0 0 1 0 7l-3 3a5 5 0 0 1-7-7l3-3",
  edit: "M4 16 16 4l4 4L8 20H4zM14 6l4 4",
  remove: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  copy: "M8 8h12v13H8zM4 16H3V3h12v1",
  letter: "M2 5h20v14H2zM2 5l10 8L22 5",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6",
  next: "M9 5l7 7-7 7",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  found: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7.5 12l3 3 6-6",
  supported: "M4 12l5 5L20 6",
  missing: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12h10",
  clarify: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 7v6m0 4v.1",
};

export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
