import type { MenuIconId } from "./moreMenu";

function Glyph({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const PATHS: Record<MenuIconId, string> = {
  save: "M5 5h10l4 4v10H5zM8 5v5h7M8 16h8",
  open: "M4 7h5l2 2h9v8H4z",
  export: "M6 19h12M12 5v10m0 0-3.5-3.5M12 15l3.5-3.5",
  video: "M5 8h9v8H5zM14 10.5 19 8v8l-5-2.5z",
  focus: "M12 5v2M12 17v2M5 12h2M17 12h2M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0z",
  search: "M11 11a4.5 4.5 0 1 1 0.01 0zM14.5 14.5 19 19",
  laser: "M5 19 14.4 7.4m0 0 2.4-2.4M14.4 7.4 16.5 9.5M7.8 16.4l2.2 2.2",
  shortcuts: "M6 7h12M6 12h12M6 17h7",
  radial: "M12 4.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15zM12 4.5V7M12 17v2.5",
  redo: "M15.8 8.2H20v4.2M19.4 12.2a8 8 0 1 1-2.3-6.5",
};

export function MenuGlyph({ id }: { id: MenuIconId }) {
  return <Glyph d={PATHS[id]} />;
}
