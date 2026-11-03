# Responsive UX plan — drawLapse

Companion to `PROJECT.md` (what the product is) and `UI/UX.md` (how it looks today). This document is the plan for making the canvas work from 360px to 2560px without becoming a different product at either end.

Nothing here adds a feature. Every change is a refactor of existing chrome.

Implementation: `src/ui/chrome/`, `src/ui/Toolbar.tsx`, `src/ui/ShortcutsModal.tsx`, `src/ui/SelectionBar.tsx`. Compact options live in `PanelHost` as a bottom sheet — there is no separate `BottomSheet.tsx`. `--chrome-bottom` lives on `:root`.

---

## Diagnosis

The current shell has three structural blockers. Media queries cannot fix any of them.

**1. The dock is a fixed-width row.** Fourteen controls at 36px plus two dividers and padding is roughly 600px. Shrinking icons below 36px is already ruled out, so below ~900px the bar wraps or clips. There is no width at which a 600px row fits a 390px phone.

**2. Up to four layers stack above the dock.** Hint pill, search row, help panel (52vh), and the arrow `optBar` can all occupy the same column. On a phone in landscape the viewport is ~390px tall. The chrome alone exceeds the screen.

**3. The side panel is always on at 216–252px.** On a 390px phone that is 55–65% of the viewport, permanently covering the infinite canvas. Principle 1 of the brief — *the board is the product, Night paper visible on all four edges* — is unsatisfiable at compact widths with a fixed side panel.

**4. Width alone is the wrong axis.** A 1024px iPad Pro in landscape and a 1024px browser window on a MacBook need different chrome: 44px targets versus 36px, no hover affordances versus hover-dependent flyouts, gesture-first versus keyboard-first. Branching on width alone guarantees one of them gets the wrong UI.

---

## Device classes

Branch on **width, pointer, and height** — all three.

```css
/* Touch capability, including iPad + trackpad (primary pointer may be fine) */
@media (any-pointer: coarse) { /* 44px floor, bottom sheet, no hover reveal */ }
@media (pointer: fine)       { /* mouse / trackpad: 36px floor, hover allowed */ }

/* Height constraint, independent of width */
@media (max-height: 560px) { /* phone landscape, short laptop windows */ }
```

| Class | Width | Typical | Pointer |
|---|---|---|---|
| **Compact** | < 600 | Phone portrait | coarse |
| **Medium** | 600–1023 | Tablet portrait, split view | coarse |
| **Expanded** | 1024–1439 | Tablet landscape **or** laptop | branch on pointer |
| **Large** | 1440–1919 | Laptop, desktop | fine |
| **XL** | ≥ 1920 | Large monitor | fine |

Expanded is the only class that must branch internally. Do not collapse that branch to save code — it's the case most likely to ship wrong.

---

## Layout per class

| | Compact | Medium | Expanded (coarse) | Expanded (fine) | Large | XL |
|---|---|---|---|---|---|---|
| Tool access | Primary bar + sheet | Primary bar + sheet | Full dock, 44px | Full dock, 36px | Full dock | Full dock |
| Dock slots visible | 5 | 8 | all | all | all | all |
| Options panel | Bottom sheet peek | Bottom sheet peek | Bottom sheet peek | Bottom sheet peek | Bottom sheet peek | Bottom sheet peek, 3-col Arch at full |
| Key badges | hidden | hidden | hidden | hidden | shown | shown |
| Save / Export / Search | in More | in More | in More | in More | inline cluster | inline cluster |
| Selection controls | Sheet section | Sheet section | Floating bar | Floating bar | Floating bar | Floating bar |
| Hit target floor | 44px | 44px | 44px | 36px | 36px | 36px |

There is **no always-on right panel**. Sketch / Arch lives in the peek pill. Dock density follows width; the sheet is used at every class (iPad landscape, fold unfolded, and mouse desktop included). Target size follows `(any-pointer: coarse)`, not primary `pointer`.

---

## Compact and Medium: two-tier dock

Replace the single row with a **primary bar plus a bottom sheet**. This is the pattern Procreate and Concepts use, and it's the only one that fits five reachable thumb targets in 360px.

### Primary bar — five slots, 44px each

```
[ Undo ] [ ▶ Play ] [ ● active tool ] [ Tools ] [ ⋯ More ]
```

Width: 5 × 44 + 4 × 6 gaps + 12 padding = **268px**. Fits 360px with margin.

- **Play is slot 2 and never moves.** It is the core feature and must never enter overflow at any breakpoint. This is a hard rule.
- Slot 3 shows the *currently active* tool's icon. Tapping it opens the tool grid; the icon is a state readout, not a fixed button.
- Redo moves to the sheet on Compact — two-finger undo and three-finger redo already exist and matter more here than on desktop, since there's no keyboard. Surface those gestures in the hint pill on first run.

### Bottom sheet — replaces the side panel

One sheet component, three snap points, drag handle at top:

| Snap | Height | Shows |
|---|---|---|
| **Peek** | 88px | One row: Sketch/Arch pill, colour swatches, nib sizes |
| **Half** | 45vh | Full tool options + Arch stamp library |
| **Full** | 88vh | Arch stamp browsing, grouped, 3 columns |

Rules:
- **Peek must leave Night paper visible above it.** That's how principle 1 survives on a phone.
- Sheet is dismissible by drag-down to a hidden state; the primary bar stays.
- Sheet content is the *same components* as the side panel, reparented. Do not fork the panel into two implementations — that's how the two surfaces drift.
- Selection style controls become a sheet section on Compact rather than a floating bar. A 640px-wide floating bar cannot work at 390px.
- Sheet never covers the primary bar. Bar sits above the sheet in z-order and in layout.

### Height-constrained override

At `max-height: 560px` (phone landscape), cap the sheet at Peek and Half only. Drop Full — there is no room, and Arch browsing in landscape on a phone is not a real use case worth designing for.

---

## Occupied bottom band — one source of truth

The selection bar's current "bottom 88px" flip threshold is a magic number, which is why it still collides with the hint pill (known problem 6).

Compute it once and expose it as a CSS custom property on the viewport:

```
--chrome-bottom = dock height
                + hint pill height (if shown)
                + optBar height (if shown)
                + sheet peek height (if shown)
                + env(safe-area-inset-bottom)
                + 12px breathing room
```

Every floating element reads `--chrome-bottom`: the selection bar flip logic, the hint pill's own offset, any future popover. Update it in one place when chrome changes, and animate the change over 150ms so nothing snaps.

This single variable resolves known problems 6 and 7 and prevents the next three collisions from being invented.

---

## Above-dock layers become mutually exclusive

Only **one** of these may occupy the column above the dock at a time:

- Tool hint pill
- Search row
- Arrow `optBar`

And **Shortcuts becomes a modal**, consistent with Export & print (known problem 7). A 52vh card stacked on the dock cannot work at any compact size, and modal is the correct pattern for a reference overlay.

The `optBar` should move into the sheet/side panel on Compact and Medium rather than stacking. Arrow route, dash and heads are tool options; they belong with the other tool options.

---

## Large and XL: spend space on fewer taps, not bigger pixels

The problem inverts above 1440px. The centered dock becomes an island, the right panel drifts far from it, and the buried items in More are still buried despite acres of free space.

**Principle: chrome density scales with available space by revealing frequency-ranked actions, not by growing targets.**

Concretely — this fixes known problem 8:

- **Large and XL:** pull `Save •`, `Export & print` and `Search` out of More into an inline cluster on the dock, right of the overflow divider. These are high-frequency; hiding them behind ⋯ costs two interactions on a screen with room to spare.
- **XL only:** Arch stamps stay 3 columns in the full sheet. Do not grow a right-hand column.
- Keyboard badges return at Large, as today.
- Do **not** increase icon size above 36px, widen the dock gaps, or add a second toolbar. Growing chrome on a big screen reads as unfinished, not generous.

---

## Making Play and replay discoverable — known problem 1

Smallest change that works, in order:

1. **Play occupies a fixed, protected slot** in every layout. Never in overflow, never reordered.
2. **An accent ring on Play while playing** — `#6965db`, 1.5px, no glow, no pulse. This stays within the one-accent rule because it is the same colour as the live particle, which is exactly what the control governs. It also satisfies the accessibility rule about not relying on colour alone, since the icon still switches between triangle and bars.
3. **Export video gets a direct path.** Currently More → Export & print → Video is three steps for the core feature. Add `Export video` as its own item in More, opening the dialog with the Video tab pre-selected. Same dialog, same code, one less step. On Large and XL, the inline Export button opens Page; a small caret next to it offers Video directly.

Do not add a tour, a mascot, a pulsing hint, or a second toolbar. The hint pill remains the only teaching surface.

---

## Premium feel — the concrete version

"Premium" in a tool UI is almost entirely the absence of specific cheapness tells. In priority order:

1. **Nothing reflows.** Layout shift is the single biggest tell. Reserve dimensions for the hint pill, the sheet, and the selection bar before content arrives. When chrome appears, the board must not jump.
2. **Optical alignment, not bounding-box alignment.** Icon glyph centres aligned, not their SVG boxes. A play triangle looks off-centre when its box is centred — nudge it ~1px right.
3. **Targets larger than they look.** Pad the hit area beyond the visual button. A 36px visual with a 44px hit area feels precise; a 44px visual feels chunky.
4. **One motion vocabulary.** 150–200ms, ease-out, opacity + 4–8px translate. Nothing else. No bounce, no spring, no scale-up. Applies to sheet snapping too — damped, never elastic.
5. **Consistent hover and pressed states across app and landing** (known problem 9). The Export dialog currently diverges most; Night-washing it is the highest-value single fix in the brief.
6. **Safe areas respected everywhere**, not just where a bug was found. `env(safe-area-inset-*)` on the sheet, primary bar, side panel and every modal.
7. **No hover-dependent affordance on coarse pointers.** Any control that only reveals its purpose on hover is invisible on a tablet. Audit flyouts specifically.

---

## Accessibility additions

Beyond what the brief already requires:

- **44px floor on all coarse pointers**, not only in the export chips where it exists today. Extend the existing media pattern to the dock, sheet and selection controls.
- Sheet needs `role="dialog"` with `aria-modal="false"` at Peek and Half, `aria-modal="true"` at Full, plus focus containment at Full and Esc to collapse.
- Tool grid in the sheet: arrow-key navigable, `aria-pressed` on the active tool.
- Drag handle needs a keyboard path — arrow keys cycle snap points when focused.
- `prefers-reduced-motion`: sheet snaps instantly, no translate on chrome, and the `--chrome-bottom` transition is disabled.
- Test at 200% browser zoom on Large. It lands in Compact-equivalent layout and must remain usable.

---

## Phases

Each phase ships independently and leaves the app better.

**Phase 1 — Foundations (no visible redesign)**
1. Resolve naming drift to drawLapse in splash, `index.html` title and all chrome. Do this first; it touches the splash and blocks later polish.
2. Night-wash the Export dialog. Keep the page preview as a white sheet — that's output, not chrome.
3. Introduce `--chrome-bottom` and migrate the selection bar flip logic and hint pill offset to it.
4. Make the above-dock layers mutually exclusive.
5. Shortcuts becomes a modal.

**Phase 2 — Pointer and target correctness**
6. Split Expanded on `pointer: coarse` vs `fine`. 44px floor on coarse across all chrome.
7. Audit and remove hover-only affordances.
8. Add the `max-height: 560px` rule set.

**Phase 3 — Compact and Medium**
9. Build the bottom sheet with three snap points, reparenting existing side-panel components. No forked implementations.
10. Two-tier primary bar with the protected Play slot.
11. Selection controls as a sheet section on Compact.
12. Move `optBar` into panel/sheet.

**Phase 4 — Large and XL density**
13. Inline Save / Export / Search cluster at Large+.
14. 280px panel and 3-column Arch at XL.
15. Direct `Export video` path.

**Phase 5 — Polish**
16. Accent ring on Play while playing.
17. Optical alignment pass on all dock icons.
18. Motion vocabulary audit — one duration, one easing.

---

## Verification matrix

Every phase must be checked against all of these. A change that fixes Compact and breaks iPad landscape is not done.

| Viewport | Pointer | Must verify |
|---|---|---|
| 360 × 800 | coarse | Primary bar fits, sheet Peek leaves paper visible, Play reachable by thumb |
| 390 × 844 | coarse | Same, plus safe-area insets on a notched device |
| 844 × 390 | coarse | Landscape: sheet capped at Half, chrome under 40% of height |
| 768 × 1024 | coarse | Tablet portrait, 44px targets, no hover affordances |
| 1024 × 768 | coarse | iPad landscape — full dock at 44px, stylus palm rejection intact |
| 1024 × 768 | fine | Laptop window — full dock at 36px, hover flyouts work |
| 1280 × 800 | fine | No dock wrap, no selection-bar collision |
| 1440 × 900 | fine | Key badges visible, inline cluster present |
| 2560 × 1440 | fine | Chrome not lost in space, 3-column Arch in the full sheet, no oversized icons, **no right panel** |
| 1440 × 900 @ 200% | fine | Degrades to Compact layout and stays usable |

Plus, on every one: first-run splash → Play particles → select a shape → Export dialog Video tab → `/` still Night.

---

## Reject

- Shrinking any hit target below 36px fine / 44px coarse
- Play in overflow, reordered, or hidden at any breakpoint
- Branching Expanded on width alone
- A second side-panel implementation for the sheet instead of reparenting
- A permanent top inspector replacing the selection bar
- Hamburger menus, tours, mascots, onboarding carousels, toast stacks
- Growing icon or dock size on large screens
- Glassmorphism on the canvas dock
- A theme picker, accounts UI, share glyph, or cloud icon
- A second accent colour, or accent as a fill on every pressed tool
- Bounce, spring, elastic sheet snapping, or any motion outside 150–200ms ease-out
- Introducing a third product name
