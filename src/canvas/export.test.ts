import assert from "node:assert/strict";
import test from "node:test";
import { EXPORT_PAD, contentBox, exportPixels, sceneIsEmpty, scenePdf, sceneSvg } from "./export.ts";
import { peakWidth, strokeMarks } from "./ink.ts";
import { emptyScene, strokePt, type Scene, type Stroke } from "./scene.ts";

const AT = Date.UTC(2026, 11, 18, 12);

function scene(items: Scene["items"]): Scene {
  return { version: 1, name: "Order platform", createdAt: AT, updatedAt: AT, items, viewport: { x: 500, y: 500, zoom: 4 } };
}

function stroke(partial: Pick<Stroke, "pts" | "size" | "style"> & Partial<Stroke>): Stroke {
  return {
    type: "stroke",
    id: "a",
    color: "#1e1e1e",
    opacity: 1,
    t0: 0,
    t1: 0,
    ...partial,
  };
}

test("export frames every stroke, including ones outside the viewport, plus 32px", () => {
  const s = scene([
    stroke({ pts: [strokePt(0, 0, 0.5, 0, 1.57), strokePt(10, 0, 0.5, 16, 1.57)], size: 3, style: "solid" }),
    stroke({ id: "b", pts: [strokePt(400, 200, 0.5, 0, 1.57)], size: 4, style: "solid" }),
  ]);
  const box = contentBox(s.items);
  assert.ok(box);
  assert.ok(box.minX <= -EXPORT_PAD);
  assert.ok(box.maxX >= 400 + EXPORT_PAD);
  assert.ok(box.maxY >= 200 + EXPORT_PAD);
  assert.equal(s.viewport.x, 500);
});

test("bounds expand by half the peak width, not the nominal size", () => {
  const mark = stroke({ pts: [strokePt(0, 0, 1, 0, 0)], size: 18, style: "solid" });
  const half = peakWidth(mark.pts, mark.size) / 2;
  assert.ok(half > mark.size / 2);
  const box = contentBox([mark]);
  assert.ok(box);
  assert.ok(box.minX <= -half - EXPORT_PAD);
  assert.ok(box.minY <= -half - EXPORT_PAD);
  assert.ok(box.maxX >= half + EXPORT_PAD);
  assert.ok(box.maxY >= half + EXPORT_PAD);
});

test("a dotted stroke keeps the last dot whole", () => {
  const mark = stroke({
    pts: [strokePt(0, 0, 1, 0, 1.57), strokePt(80, 0, 1, 40, 1.57)],
    size: 8,
    style: "dot",
  });
  let edge = -Infinity;
  for (const stamp of strokeMarks(mark.pts, mark.size, mark.style)) {
    if (stamp.kind === "dot") edge = Math.max(edge, stamp.x + stamp.w / 2);
  }
  const box = contentBox([mark]);
  assert.ok(box);
  assert.ok(edge > 80);
  assert.ok(box.maxX >= edge + EXPORT_PAD);
});

test("a single dot stays small and a 3× export is three times the 1× frame", () => {
  const dot = stroke({ pts: [strokePt(0, 0, 1, 0, Math.PI / 2)], size: 3, style: "solid" });
  const box = contentBox([dot]);
  assert.ok(box);
  const at1 = exportPixels(box, 1);
  const at3 = exportPixels(box, 3);
  assert.ok(at1.width > 60 && at1.width < 90);
  assert.ok(at1.height > 60 && at1.height < 90);
  assert.equal(at3.width, at1.width * 3);
  assert.equal(at3.height, at1.height * 3);
  const tight = contentBox([dot], 0);
  assert.ok(tight);
  assert.equal(box.minX, tight.minX - EXPORT_PAD);
  assert.equal(EXPORT_PAD * 3, 96);
  assert.equal((at3.width / (box.maxX - box.minX)) * EXPORT_PAD, 96);
});

test("a wide stroke does not get padded out to a square", () => {
  const mark = stroke({
    pts: [strokePt(0, 0, 1, 0, Math.PI / 2), strokePt(200, 0, 1, 400, Math.PI / 2)],
    size: 3,
    style: "solid",
  });
  const box = contentBox([mark]);
  assert.ok(box);
  const px = exportPixels(box, 1);
  assert.ok(px.width > px.height * 2);
});

test("an empty canvas has nothing to export", () => {
  const s = emptyScene(AT);
  assert.equal(contentBox(s.items), null);
  assert.equal(sceneIsEmpty(s), true);
  assert.equal(sceneSvg(s, { theme: "night" }), null);
  assert.equal(scenePdf(s, { theme: "night" }), null);
});

test("svg stamps dots as circles and dashes with round caps, in the theme it is given", () => {
  const s = scene([
    stroke({ id: "d", pts: [strokePt(0, 0, 0.5, 0, 1.57), strokePt(80, 0, 0.5, 40, 1.57)], size: 3, style: "dot" }),
    stroke({ id: "h", pts: [strokePt(0, 20, 0.2, 0, 0.4), strokePt(80, 20, 1, 40, 0.2)], size: 3, style: "dash" }),
  ]);
  const paper = sceneSvg(s, { theme: "paper" });
  assert.ok(paper);
  assert.match(paper, /<circle /);
  assert.match(paper, /stroke-linecap="round"/);
  assert.equal(paper.includes("setLineDash"), false);
  assert.match(paper, /#f7f5f0/);
  const night = sceneSvg(s, { theme: "night", pattern: "dots", gap: 22, contrast: 1 });
  assert.ok(night);
  assert.match(night, /#1a1916/);
  assert.equal(night.includes("#f7f5f0"), false);
  assert.match(night, /<pattern /);
  assert.match(night, /x="-11"/);
  const clear = sceneSvg(s, { theme: "night", transparent: true, pattern: "dots", gap: 22, contrast: 1 });
  assert.ok(clear);
  assert.equal(clear.includes("<rect"), false);
  assert.equal(clear.includes("<pattern"), false);
  assert.match(clear, /viewBox="/);
  assert.equal(clear.includes("500"), false);
});

test("pdf is one page sized to the content and does not follow the viewport", () => {
  const s = scene([
    stroke({ pts: [strokePt(0, 0, 1, 0, 1.57), strokePt(100, 0, 1, 20, 1.57)], color: "#111111", size: 3, style: "dash" }),
  ]);
  const bytes = scenePdf(s, { theme: "night" });
  assert.ok(bytes);
  const pdf = new TextDecoder().decode(bytes);
  assert.match(pdf, /^%PDF-1\.4/);
  assert.match(pdf, /1 J/);
  const box = contentBox(s.items)!;
  const w = Math.round((box.maxX - box.minX) * 100) / 100;
  assert.match(pdf, new RegExp(`/MediaBox \\[0 0 ${w}`));
  assert.match(pdf, /0\.1 0\.1 0\.09 rg/);
  assert.equal(pdf.includes("0.97 0.96 0.94"), false);
});
