/** App paths. Old `/canvas` URLs still resolve so a saved link keeps working. */
export function editorPath(id: string): string {
  return `/c/${id}`;
}

export function parseEditorId(pathname: string): string | null {
  const next = pathname.match(/^\/c\/([A-Za-z0-9]+)$/);
  if (next) return next[1]!;
  const legacy = pathname.match(/^\/canvas\/([A-Za-z0-9]+)$/);
  return legacy ? legacy[1]! : null;
}

export function isDashboardPath(pathname: string): boolean {
  return pathname === "/" || pathname === "" || pathname === "/canvases" || pathname === "/canvases/";
}

export function isEditorPath(pathname: string): boolean {
  return parseEditorId(pathname) !== null || pathname === "/canvas" || pathname === "/canvas/";
}

export function canonicalPath(pathname: string): string | null {
  if (pathname === "/canvases" || pathname === "/canvases/" || pathname === "/canvas" || pathname === "/canvas/") return "/";
  const legacy = pathname.match(/^\/canvas\/([A-Za-z0-9]+)$/);
  return legacy ? `/c/${legacy[1]}` : null;
}
