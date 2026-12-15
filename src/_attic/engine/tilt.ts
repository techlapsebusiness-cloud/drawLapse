/**
 * Safari/iPadOS reports altitudeAngle + azimuthAngle (radians) and often
 * leaves tiltX/tiltY at 0. Chrome/Android reports tiltX/tiltY (degrees).
 * Formulas are the W3C Pointer Events conversion.
 */

export type Tilt = {
  tiltX: number;
  tiltY: number;
  altitude: number;
  azimuth: number;
};

type SphericalPointer = PointerEvent & {
  altitudeAngle?: number;
  azimuthAngle?: number;
};

export function sphericalToTilt(
  altitudeAngle: number,
  azimuthAngle: number,
): { tiltX: number; tiltY: number } {
  const radToDeg = 180 / Math.PI;
  let tiltXrad = 0;
  let tiltYrad = 0;

  if (altitudeAngle === 0) {
    if (azimuthAngle === 0 || azimuthAngle === 2 * Math.PI) tiltXrad = Math.PI / 2;
    if (azimuthAngle === Math.PI / 2) tiltYrad = Math.PI / 2;
    if (azimuthAngle === Math.PI) tiltXrad = -Math.PI / 2;
    if (azimuthAngle === (3 * Math.PI) / 2) tiltYrad = -Math.PI / 2;
    if (azimuthAngle > 0 && azimuthAngle < Math.PI / 2) {
      tiltXrad = Math.PI / 2;
      tiltYrad = Math.PI / 2;
    }
    if (azimuthAngle > Math.PI / 2 && azimuthAngle < Math.PI) {
      tiltXrad = -Math.PI / 2;
      tiltYrad = Math.PI / 2;
    }
    if (azimuthAngle > Math.PI && azimuthAngle < (3 * Math.PI) / 2) {
      tiltXrad = -Math.PI / 2;
      tiltYrad = -Math.PI / 2;
    }
    if (azimuthAngle > (3 * Math.PI) / 2 && azimuthAngle < 2 * Math.PI) {
      tiltXrad = Math.PI / 2;
      tiltYrad = -Math.PI / 2;
    }
  } else {
    const tanAlt = Math.tan(altitudeAngle);
    tiltXrad = Math.atan(Math.cos(azimuthAngle) / tanAlt);
    tiltYrad = Math.atan(Math.sin(azimuthAngle) / tanAlt);
  }

  return {
    tiltX: tiltXrad * radToDeg,
    tiltY: tiltYrad * radToDeg,
  };
}

export function tiltToSpherical(
  tiltX: number,
  tiltY: number,
): { altitude: number; azimuth: number } {
  const tiltXrad = (tiltX * Math.PI) / 180;
  const tiltYrad = (tiltY * Math.PI) / 180;

  let azimuth = 0;
  if (tiltX === 0) {
    if (tiltY > 0) azimuth = Math.PI / 2;
    else if (tiltY < 0) azimuth = (3 * Math.PI) / 2;
  } else if (tiltY === 0) {
    if (tiltX < 0) azimuth = Math.PI;
  } else if (Math.abs(tiltX) === 90 || Math.abs(tiltY) === 90) {
    azimuth = 0;
  } else {
    azimuth = Math.atan2(Math.tan(tiltYrad), Math.tan(tiltXrad));
    if (azimuth < 0) azimuth += 2 * Math.PI;
  }

  let altitude = 0;
  if (Math.abs(tiltX) === 90 || Math.abs(tiltY) === 90) {
    altitude = 0;
  } else if (tiltX === 0) {
    altitude = Math.PI / 2 - Math.abs(tiltYrad);
  } else if (tiltY === 0) {
    altitude = Math.PI / 2 - Math.abs(tiltXrad);
  } else {
    altitude = Math.atan(
      1 / Math.sqrt(Math.tan(tiltXrad) ** 2 + Math.tan(tiltYrad) ** 2),
    );
  }

  return { altitude, azimuth };
}

export function readTilt(event: PointerEvent): Tilt {
  const ev = event as SphericalPointer;
  let tiltX = event.tiltX ?? 0;
  let tiltY = event.tiltY ?? 0;
  let altitude = ev.altitudeAngle;
  let azimuth = ev.azimuthAngle;

  const hasSpherical =
    typeof altitude === "number" &&
    Number.isFinite(altitude) &&
    typeof azimuth === "number" &&
    Number.isFinite(azimuth);
  const tiltLooksEmpty = tiltX === 0 && tiltY === 0;

  if (hasSpherical && tiltLooksEmpty) {
    const converted = sphericalToTilt(altitude, azimuth);
    tiltX = converted.tiltX;
    tiltY = converted.tiltY;
  } else if (!hasSpherical || (tiltLooksEmpty === false && altitude === 0 && azimuth === 0)) {
    const converted = tiltToSpherical(tiltX, tiltY);
    altitude = converted.altitude;
    azimuth = converted.azimuth;
  }

  return {
    tiltX,
    tiltY,
    altitude: altitude ?? Math.PI / 2,
    azimuth: azimuth ?? 0,
  };
}
