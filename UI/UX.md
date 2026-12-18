# drawLapse — UI/UX brief

What the canvas interface is today, and the rules it is built on. Product scope lives in `PROJECT.md`; this file covers layout, sizing, states, and interaction.

---

## Files

| What | Where |
| --- | --- |
| Shell layout and every in-app style | `src/ui/shell.module.css` |
| App root, keyboard shortcuts, autosave wiring | `src/App.tsx` |
| Top bar and app menu | `src/ui/TopBar.tsx` |
| Rail | `src/ui/Rail.tsx` |
| Panel and its state machine | `src/ui/Panel.tsx`, `src/ui/panel.ts` |
| Canvas host, layers, zoom cluster | `src/ui/CanvasView.tsx` |
| Rail entries, save labels, "coming soon" tooltips | `src/ui/shellConfig.ts` |
| Icons | `src/assets/icons/icons.ts` via `src/ui/Icon.tsx` |
| Tokens | `src/index.css` |
| Sign-in and account | `src/ui/AuthModal.tsx`, `src/ui/AccountSheet.tsx` (unchanged by the reset) |

---

## Surfaces

`/canvas` is the app. Everything else (`/`, `/go/<campaign>`, Learn, legal pages) is the marketing site, which is frozen and styled separately in `src/landing/landing.css`. Do not edit it as part of canvas work.

The canvas has exactly three chrome surfaces: **top bar**, **rail**, **panel**. The zoom cluster floats on the canvas. Nothing else is anchored to the bottom edge.

```
┌──────────────────────────── top bar ────────────────────────────┐
│ ☰  Untitled  Saved  ↶ ↷ ⊞                   │ Export Share ▶ Play │
├──────┬──────────────────────────────────────────┬────────────────┤
│ rail │                                          │ panel          │
│  ↖   │                                          │ (Properties,   │
│  ✋  │               canvas                     │  only while a  │
│  ──  │                                          │  stroke is     │
│  ✎   │                                          │  selected)     │
│  ⌫   │                                 − 100% + │                │
│  ⚙   │                                          │                │
└──────┴──────────────────────────────────────────┴────────────────┘
```

### Sizes

Sizes switch on **input type, not width**: `@media (pointer: coarse)` gives touch sizes.

| | Fine pointer | Coarse pointer |
| --- | --- | --- |
| Top bar height `--top-h` | 44px | 52px |
| Rail width `--rail-w` | 52px | 60px |
| Panel width `--panel-w` | 272px | 300px |
| Button target `--target` | 36px | 44px |

### Panel presentation

Width decides only how the panel is presented:

| Viewport width | Panel |
| --- | --- |
| ≥ 1100px | A column; the canvas narrows beside it |
| 600–1099px | Overlays the canvas on the right, full height below the top bar |
| < 600px | Overlays the whole canvas below the top bar |

Below 600px the top bar also drops the text labels on Export, Share, and Play, keeping their icons.

---

## Top bar

Left to right: **menu** (opens a small menu with Account) · document name `Untitled` · **save caption** · Undo · Redo · Snap · spacer · separator · Export · Share · Play.

- The save caption is IBM Plex Mono 11px in the muted color, with `role="status"`. It reads `Saved`, `Saving…`, `Unsaved`, `Save failed`, or `Not saving: newer file`; the last two turn orange-red (`#e5866b`). It is the only save feedback. There are no toasts.
- Undo and Redo are disabled when their stacks are empty.
- Snap, Export, Share, and Play are visible but disabled (`aria-disabled="true"`, muted, 55% opacity). Their tooltips say what is coming. **They are never hidden.**

## Rail

Select (V) · Pan (H) ─ Pencil (P) · Eraser (E) ─ Settings, with Settings pinned to the bottom and disabled like the top-bar placeholders. The active tool has `aria-pressed="true"`, the pressed fill, and the accent icon color.

## Panel

Shows exactly one context at a time. `panel.ts` defines it as a union, `{ kind: "none" } | { kind: "properties", itemId }`, so two at once cannot be represented. Every change goes through `panelReducer`.

- Selecting a stroke opens **Properties**: type, color swatch and hex, width, points, time to draw. Values are in mono.
- Selecting another stroke replaces the context. Clicking empty paper, closing the panel, switching to a tool other than Select, or erasing or undoing away the selected stroke closes it.
- The selected stroke gets a dashed accent box on the canvas.

## Zoom cluster

Bottom-right of the canvas, 12px from both edges (plus the safe-area inset): − · percentage · +. The percentage (mono 12px) resets to 100%. Buttons step by 1.25×, anchored at the centre of the view.

---

## Interaction

| Input | Result |
| --- | --- |
| V / H / P / E | Select / Pan / Pencil / Eraser |
| ⌘Z or Ctrl+Z | Undo |
| ⇧⌘Z, ⇧Ctrl+Z, Ctrl+Y | Redo |
| Space + drag | Pan, with any tool |
| Scroll / two-finger trackpad | Pan |
| Ctrl/⌘ + wheel, trackpad pinch | Zoom at the pointer |
| Two fingers on a touchscreen | Pan and pinch-zoom, anchored between the fingers |

- Shortcuts are ignored while typing in a field.
- The canvas has `touch-action: none` on the canvas only; the browser never scrolls or zooms the page from it. `overscroll-behavior: none` is set on the canvas and on `html, body`.
- Palm rejection: once a pen or a pencil hover has been seen this session, one finger pans and does not draw. A single touch is dropped while the pen is down, hovering, or for 700ms after it lifts, and a finger stroke already started is discarded without becoming an undo. Two fingers still pinch. Finger draws (canvas settings, off by default, remembered) lets a finger use the tool. A fresh load with no pen lets a finger draw.
- Each pen, mouse, or finger gesture is one undo step: one stroke, or everything one eraser drag removed. A discarded palm stroke is not a step.
- Cursors: crosshair for Pencil and Eraser, grab for Pan and while Space is held, the default arrow for Select.

---

## Tokens

Night only, from `src/index.css`.

| Token | Value |
| --- | --- |
| `--paper` | `#1a1916` |
| `--ui` | `#242320` |
| `--ink` | `#f0ece4` |
| `--muted` | `#a39e93` |
| `--border` | `#3d3b36` |
| `--hover` | `#2e2c28` |
| `--pressed` | `#3a3833` |
| `--accent` | `#6965db` |
| `--font-sans` | IBM Plex Sans |
| `--font-mono` | IBM Plex Mono |

Type: document name 14/500; buttons and labels 13/500; panel title 13/600; property labels 13; values, save caption and zoom percentage in mono at 11–12.

Shape: buttons 8px radius; app menu and zoom cluster 10px radius with a 1px border on `--ui`; color swatch 4px. Hairlines are 1px `--border`.

---

## Rules

- **Three surfaces.** Top bar, rail, panel. A new control goes into one of them; it does not get its own floating bar.
- **One panel context.** Add a member to the union in `panel.ts`; never render two contexts side by side.
- **Size by pointer, present by width.** Target sizes come from `pointer: coarse`. Width only moves the panel between column and overlay.
- **Disabled, not hidden.** Planned controls stay visible and disabled with a tooltip until they work.
- **No toasts.** Status is quiet text in place.
- **Hover is for mice.** Hover styles sit under `@media (hover: hover) and (pointer: fine)` so touch never sticks in a hover state.
- **Safe areas.** The top bar, rail, panel, and zoom cluster pad by `env(safe-area-inset-*)`.

## Accessibility

- Every icon-only button has an `aria-label`; buttons with a shortcut include it (`Pencil (P)`).
- Rail tools use `aria-pressed`. Placeholders use `aria-disabled` so they stay focusable and keep their tooltips.
- The panel is an `aside` labelled by its context; its close button is labelled `Close panel`.
- The menu uses `role="menu"` / `menuitem`, and closes on Escape or an outside press.
- Focus is a 2px accent outline inset by 2px on every button.
