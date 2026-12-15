const DEG = Math.PI / 180;
export const UPRIGHT = Math.PI / 2;

/** tiltX/tiltY in degrees → altitude in radians (π/2 upright, 0 flat). */
export function altitudeFromTilt(tiltX: number, tiltY: number): number {
  const tx = Math.tan(tiltX * DEG);
  const ty = Math.tan(tiltY * DEG);
  const lean = Math.hypot(tx, ty);
  return lean === 0 ? UPRIGHT : Math.atan(1 / lean);
}

export function azimuthFromTilt(tiltX: number, tiltY: number): number {
  return Math.atan2(Math.tan(tiltY * DEG), Math.tan(tiltX * DEG));
}

/** altitude/azimuth in radians → tiltX/tiltY in degrees. */
export function tiltFromAltitude(altitude: number, azimuth: number): { tiltX: number; tiltY: number } {
  if (altitude >= UPRIGHT) return { tiltX: 0, tiltY: 0 };
  const t = Math.tan(altitude);
  return { tiltX: Math.atan(Math.cos(azimuth) / t) / DEG, tiltY: Math.atan(Math.sin(azimuth) / t) / DEG };
}

type TiltSource = { pointerType: string; tiltX?: number; tiltY?: number; altitudeAngle?: number };

/** Chrome fills tiltX/tiltY and Safari fills altitudeAngle; whichever is present wins. */
export function readAltitude(e: TiltSource): number {
  if (e.pointerType !== "pen") return UPRIGHT;
  const tx = e.tiltX ?? 0;
  const ty = e.tiltY ?? 0;
  if (tx !== 0 || ty !== 0) return altitudeFromTilt(tx, ty);
  if (typeof e.altitudeAngle === "number" && Number.isFinite(e.altitudeAngle)) return e.altitudeAngle;
  return UPRIGHT;
}
