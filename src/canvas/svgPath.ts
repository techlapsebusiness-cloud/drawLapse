/** Turns an SVG path into PDF operators in the same coordinate space. */

function cubic(x1: number, y1: number, x2: number, y2: number, x: number, y: number): string {
  return `${n(x1)} ${n(y1)} ${n(x2)} ${n(y2)} ${n(x)} ${n(y)} c`;
}

function n(v: number): string {
  return String(Math.round(v * 100) / 100);
}

/** PDF path for an SVG `d` string. Unknown commands are skipped. */
export function svgPathToPdf(d: string): string {
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const out: string[] = [];
  let i = 0;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let prev = "";
  let pcx = 0;
  let pcy = 0;
  const take = (count: number): number[] => {
    const got: number[] = [];
    while (got.length < count && i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)) {
      got.push(Number(tokens[i++]));
    }
    return got;
  };
  while (i < tokens.length) {
    let cmd = tokens[i]!;
    if (!/^[A-Za-z]$/.test(cmd)) {
      cmd = prev;
    } else {
      i++;
    }
    const rel = cmd === cmd.toLowerCase();
    const c = cmd.toUpperCase();
    if (c === "Z") {
      out.push("h");
      cx = sx;
      cy = sy;
      prev = cmd;
      continue;
    }
    if (c === "M") {
      const [x0, y0] = take(2);
      if (x0 === undefined || y0 === undefined) break;
      cx = rel ? cx + x0 : x0;
      cy = rel ? cy + y0 : y0;
      sx = cx;
      sy = cy;
      out.push(`${n(cx)} ${n(cy)} m`);
      prev = rel ? "l" : "L";
      continue;
    }
    if (c === "L") {
      const [x0, y0] = take(2);
      if (x0 === undefined || y0 === undefined) break;
      cx = rel ? cx + x0 : x0;
      cy = rel ? cy + y0 : y0;
      out.push(`${n(cx)} ${n(cy)} l`);
      prev = cmd;
      continue;
    }
    if (c === "H") {
      const [x0] = take(1);
      if (x0 === undefined) break;
      cx = rel ? cx + x0 : x0;
      out.push(`${n(cx)} ${n(cy)} l`);
      prev = cmd;
      continue;
    }
    if (c === "V") {
      const [y0] = take(1);
      if (y0 === undefined) break;
      cy = rel ? cy + y0 : y0;
      out.push(`${n(cx)} ${n(cy)} l`);
      prev = cmd;
      continue;
    }
    if (c === "C") {
      const v = take(6);
      if (v.length < 6) break;
      const x1 = rel ? cx + v[0]! : v[0]!;
      const y1 = rel ? cy + v[1]! : v[1]!;
      const x2 = rel ? cx + v[2]! : v[2]!;
      const y2 = rel ? cy + v[3]! : v[3]!;
      cx = rel ? cx + v[4]! : v[4]!;
      cy = rel ? cy + v[5]! : v[5]!;
      pcx = x2;
      pcy = y2;
      out.push(cubic(x1, y1, x2, y2, cx, cy));
      prev = cmd;
      continue;
    }
    if (c === "S") {
      const v = take(4);
      if (v.length < 4) break;
      const x1 = prev.toUpperCase() === "C" || prev.toUpperCase() === "S" ? 2 * cx - pcx : cx;
      const y1 = prev.toUpperCase() === "C" || prev.toUpperCase() === "S" ? 2 * cy - pcy : cy;
      const x2 = rel ? cx + v[0]! : v[0]!;
      const y2 = rel ? cy + v[1]! : v[1]!;
      cx = rel ? cx + v[2]! : v[2]!;
      cy = rel ? cy + v[3]! : v[3]!;
      pcx = x2;
      pcy = y2;
      out.push(cubic(x1, y1, x2, y2, cx, cy));
      prev = cmd;
      continue;
    }
    if (c === "Q") {
      const v = take(4);
      if (v.length < 4) break;
      const qx = rel ? cx + v[0]! : v[0]!;
      const qy = rel ? cy + v[1]! : v[1]!;
      const x = rel ? cx + v[2]! : v[2]!;
      const y = rel ? cy + v[3]! : v[3]!;
      const x1 = cx + (2 / 3) * (qx - cx);
      const y1 = cy + (2 / 3) * (qy - cy);
      const x2 = x + (2 / 3) * (qx - x);
      const y2 = y + (2 / 3) * (qy - y);
      pcx = qx;
      pcy = qy;
      cx = x;
      cy = y;
      out.push(cubic(x1, y1, x2, y2, cx, cy));
      prev = cmd;
      continue;
    }
    if (c === "A") {
      const v = take(7);
      if (v.length < 7) break;
      cx = rel ? cx + v[5]! : v[5]!;
      cy = rel ? cy + v[6]! : v[6]!;
      out.push(`${n(cx)} ${n(cy)} l`);
      prev = cmd;
      continue;
    }
    break;
  }
  return out.join(" ");
}
