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
  settings: "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM12 3.6v2M12 18.4v2M4.6 6.2l1.5 1.5M17.9 16.3l1.5 1.5M3.6 12h2M18.4 12h2M4.6 17.8l1.5-1.5M17.9 7.7l1.5-1.5",
  shortcuts: "M6 7h12M6 12h12M6 17h7",
  radial: "M12 4.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15zM12 4.5V7M12 17v2.5",
  redo: "M15.8 8.2H20v4.2M19.4 12.2a8 8 0 1 1-2.3-6.5",
  account: "M12 12a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM6 19.2c.8-2.6 3-4.2 6-4.2s5.2 1.6 6 4.2",
  cut: "M7 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8.6 9.4 20 4M8.6 14.6 20 20",
  copy: "M8 8h10v12H8zM6 16H5V4h11v2",
  paste: "M8 5h8M9 3h6v4H9zM7 8h10v12H7z",
  delete: "M6 7h12M9 7V5h6v2M9 10v8M12 10v8M15 10v8M8 7l1 13h6l1-13",
  group: "M6 8h6v6H6zM12 12h6v6h-6z",
  ungroup: "M6 7h5v5H6zM13 12h5v5h-5zM11 9h2M12 8v2",
  front: "M7 6h8v6H7zM9 12h8v6H9z",
  back: "M9 12h8v6H9zM7 6h8v6H7z",
  lock: "M8 11V8a4 4 0 0 1 8 0v3M7 11h10v9H7z",
  select: "M5 5h6v6H5zM13 13h6v6h-6z",
  zoom: "M11 11a4.5 4.5 0 1 1 0.01 0zM14.5 14.5 19 19M8 11h6",
  grid: "M6 6h12v12H6zM6 12h12M12 6v12",
  docs: "M6 5h8l4 4v10H6zM14 5v4h4",
};

export function MenuGlyph({ id }: { id: MenuIconId }) {
  return <Glyph d={PATHS[id]} />;
}
