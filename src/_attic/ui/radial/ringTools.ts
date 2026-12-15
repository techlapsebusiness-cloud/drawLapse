/**
 * Rotating ring slots. Play is pinned and is not in this list.
 * Laser lives in More — the twelfth slot must stay a route to Save / Export / the toggle.
 */
export const RING_SLOTS = [
  "pen",
  "eraser",
  "select",
  "hand",
  "shapes",
  "arrow",
  "text",
  "note",
  "frame",
  "image",
  "stamp",
  "more",
] as const;

export const RING_SLOT_STEP_DEG = 360 / RING_SLOTS.length;

export type RingSlot = (typeof RING_SLOTS)[number];

export const RING_SLOT_LABELS: Record<RingSlot, string> = {
  pen: "Pencil",
  eraser: "Eraser",
  select: "Select",
  hand: "Hand",
  shapes: "Shapes",
  arrow: "Arrow",
  text: "Text",
  note: "Sticky note",
  frame: "Frame",
  image: "Image",
  stamp: "Stamp",
  more: "More",
};

export const PINNED_CONTROL = "play" as const;

export function isMoreSlot(slot: RingSlot): boolean {
  return slot === "more";
}

/** Full-circle slot angle. 0° is 12 o'clock; every slot is always on the ring. */
export function toolAngle(index: number, homeOffset: number, spin = 0): number {
  const n = RING_SLOTS.length;
  const visIndex = (((index - homeOffset) % n) + n) % n;
  const deg = visIndex * RING_SLOT_STEP_DEG + spin;
  return ((deg % 360) + 360) % 360;
}

export function allSlotAngles(homeOffset: number, spin = 0): { slot: RingSlot; deg: number }[] {
  return RING_SLOTS.map((slot, index) => ({ slot, deg: toolAngle(index, homeOffset, spin) }));
}
