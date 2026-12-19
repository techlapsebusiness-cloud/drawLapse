# drawLapse — project brief

This file describes what exists in the repository today. It is not a roadmap. If something is not written here, it does not exist in the app.

---

## State of the product

The canvas was reset to a **pencil-and-eraser canvas** (tag `pre-reset` marks the code before the reset). Everything else the canvas used to have — diagram tools, connectors, stamps, live motion, video replay, themes — was removed or moved to `src/_attic/` as unimportable reference.

The marketing site, the Google sign-in, and the Razorpay subscription were **not** touched by the reset. The landing page and the Learn pages still describe the pre-reset product (live diagrams, video replay, Arch mode). That copy is frozen and currently overstates the app; do not quote it as a feature list.

| Field | Value |
| --- | --- |
| **Product name** | drawLapse |
| **Studio / publisher** | Techlapse |
| **HTML title** | drawLapse |
| **Stage** | Pre-release. No launch numbers, customers, or social proof. |
| **Canvas URL** | `/canvas` (production requires Google sign-in; `vite dev` skips it). `/canvases` is the gallery. `/s/:id` is a read-only shared canvas. |
| **IndexedDB** | database `drawlapse-canvas`, stores `scenes` (one record per canvas id), `thumbs` (webp blobs), `meta` (`active`). A legacy record at key `current` is moved onto its own id on open. |
| **Document name** | Date by default, `Canvas 18 Dec`. Click the title to rename. Empty reverts to the date. Max 80 characters. |

---

## The canvas

### Tools

| Tool | Key | What it does |
| --- | --- | --- |
| Select | V | Click a stroke to select it. The Properties panel opens. Click empty paper to deselect. |
| Pan | H | Drag to move the view. |
| Pencil | P | Draws. The default tool. |
| Eraser | E | Deletes every stroke it touches, whole. It never cuts a stroke. |

Undo is ⌘Z / Ctrl+Z. Redo is ⇧⌘Z, ⇧Ctrl+Z, or Ctrl+Y.

### Pencil

One pen. Its colour, width, opacity and style are chosen from the rail and apply to the next stroke; a stroke reads them once at pen-down. Width is screen px at the zoom the stroke starts at, stored divided by zoom.

| Setting | Choices |
| --- | --- |
| Width | 1.5, 3, 5, 8, 12, 18 px (default 3) |
| Opacity | 20, 40, 60, 80, 100 % (default 100) |
| Style | solid, dash, dot, dash-dot (default solid) |
| Colour | 8 hues × 3 shades, 8 neutrals, a custom colour by picker or hex, and the last 8 used (default `#f0ece4`) |

`PEN = { thinning: 0.60, taperIn: 6, taperOut: 10, speed: 0.28, tilt: 0.42 }`

- **Width** comes from pressure (through a smoothstep, floored so the lightest touch still marks), speed (fast thins, measured in nib widths per ms so zoom does not change it), and tilt (laying the pencil over widens it). Starts and ends taper.
- **Positions of a solid stroke are never filtered.** Every sample is stored where it was drawn. The only drop is a sample closer than 0.18 screen px to the previous one. Curves between samples are drawn with a render-only spline; stored points are unchanged.
- A dashed, dotted or dash-dot stroke is smoothed at draw time (a short average, then points closer than a quarter of the nominal width are dropped) and every mark is the nominal width. Pressure, speed and tilt do not change it. The stored samples are still the raw ones.
- A tap is a dot. There is no minimum point count.
- Coalesced pointer events are all used. Predicted events are drawn on the wet layer only and never stored.
- Tilt reads `tiltX`/`tiltY` when present, otherwise `altitudeAngle`, otherwise upright. Mouse and touch are always upright.
- `pointercancel` ends a stroke exactly like `pointerup`.

### Stroke styles

Dashed, dotted and dash-dot strokes are stamped, not outlined. The centreline is smoothed at draw time — a triangular average over five samples, then anything closer than a quarter of the nominal width is dropped — then a centripetal Catmull-Rom through what remains, resampled at uniform arc length (`min(0.75, width/4)` world units) and walked from the first sample. Marks are cut exactly at the pattern distances, so a redraw or a longer wet stroke does not move earlier marks. A dot is a filled circle of the nominal width; a dash is a polyline along the path stroked at that same width with round caps. Pressure, speed and tilt do not change a patterned stroke. The rhythm is in multiples of the nominal width — dash on 4 / off 3, dot on 0 / off 2.4, dash-dot on 4 / off 2 then on 0 / off 2 — and zoom changes neither the rhythm nor the width. Marks are built once per committed stroke and cached. Solid strokes stay one filled outline, still varying with pressure, speed and tilt, and are not smoothed. Strokes saved before styles existed load as solid at full opacity. Set `localStorage["ic-ink-trace"]` to `1` before loading to keep each finished stroke's raw samples on `window.__inkTraces`.

### Eraser

Whole strokes only. Reach is 8 screen px plus half the stroke's width. Fast swipes are sampled along their path so nothing between two pointer events is skipped. Strokes disappear as the eraser touches them; the whole gesture is one undo step.

### Undo

A command stack: `add` (one stroke) and `remove` (every stroke one erase gesture touched, with original positions). One entry per gesture. No scene snapshots. A new action clears redo.

### Pan and zoom

- Two-finger drag pans; pinch zooms, anchored between the fingers. Two or more touches are always that gesture, including while a pen stroke is in progress; the pen stroke is kept.
- Space + drag pans with any tool. Trackpad scroll pans. Ctrl/⌘ + wheel (and trackpad pinch) zooms, anchored at the pointer.
- Zoom range 10%–800%. The zoom cluster (−, percentage, +) sits bottom-right; the percentage resets to 100%. Its buttons zoom around the centre of the view.
- Palm rejection is pen-exclusive for the page load. `penSeen` is memory only: it is not stored and it does not expire on a timer. Until a pen event, a finger uses the current tool. After a pen or a pencil hover, one finger pans and never draws, except while the pen is down, hovering, or for 700ms after it lifts or the hover ends — that single touch is dropped, with no stroke and no pan. A one-finger stroke or pan already in progress is discarded when the pen goes down or a hover starts. The discard is not an undo step. `pointercancel` ends a stroke the same way `pointerup` does. Hover is used only when the browser sends it (`pointerover` / a pen move with no button); otherwise pen-down still cancels the palm stroke. Contact width and height are not read. Set `localStorage["ic-palm-log"]` to `1` before loading to log `pointerType`, `pointerId`, `width`, `height`, `pressure` and the touch count.
- Finger draws, in canvas settings, default off. On, a finger uses the current tool and palm rejection is skipped. A reload with no pen is neutral again, so a finger draws without the setting.

### Saving

Autosave to IndexedDB 800ms after the last change. The top bar shows the state as a small mono caption — `Saved`, `Saving…`, `Unsaved`, `Save failed`, or `Not saving: newer file` — never a toast. A stored scene with a different `version` is not loaded or overwritten.

### Shell

Three surfaces: **top bar**, **rail**, **panel**.

- **Top bar:** menu (Canvases, Account) · canvas name · save caption · Undo · Redo │ Export · Share · Play.
- **Rail:** Select · Pan · Pencil · Eraser ─ colour · size · style ─ canvas.
- **Panel:** Properties of the selected stroke (type, colour, width, style, opacity, point count, time to draw). Hidden when nothing is selected. There is no permanent pencil panel: pen options live in the rail.

**Rail state cells.** The colour cell is a filled square; the size cell is a stroke at the current width; the style cell is the current pattern. Size and style are drawn by the page's own outline and dash code (`paintPreview`), so a cell cannot disagree with the ink. Each opens a popover:

- Popovers sit against the rail's right edge, level with their trigger, clamped 6px inside the canvas, and never over its centre. Widths: colour 260, size 250, style 214 (touch: 308, 298, 214, to fit the 32px swatches and 46px cells).
- Picking a style closes it; picking a size, opacity or colour keeps it open. Tapping the open trigger closes it; Esc closes it.
- There is no scrim. A capture-phase `pointerdown` listener on `document` closes the popover and lets the same event through, so the pen-down that dismisses it also draws.

**Canvas settings** (the canvas button) is a centred 320px dialog, closed by Esc, × or a tap outside. Background none/dots/grid/lines, spacing 14/22/32/44, contrast 25/50/75/100 %, snap, theme Night/Paper, finger draws off/on (default off); every choice shows a real preview. The background is a CSS SVG tile on the canvas host, anchored to world space; below 9 screen px it doubles its spacing. It is not a third canvas. On Paper, strokes in Night's default ink draw in Paper's, and the reverse; saved colours do not change.

**Look.** Every corner is square. Cells are squares with a 1px `--line-2` border, no fill, and an accent border when on. Values are IBM Plex Mono. No sliders, toggles, round dots, or shadows on controls. Sizes branch on `pointer: coarse` only: rail 52/60, cell 38/46, icon 18/20, swatch 26/32.

**Keys.** V H P E tools · 1–4 style · `[` `]` size · Esc closes.

**Remembered** in `localStorage`: `ic-pen-style`, `ic-pen-size`, `ic-pen-color`, `ic-pen-opacity`, `ic-pen-recent`, `ic-canvas-pattern`, `ic-canvas-gap`, `ic-canvas-contrast`, `ic-canvas-snap`, `ic-finger-draws`, `ic-theme`. A value that is not one of the choices falls back to its default. `penSeen` is not among them.

Snap lives in the canvas dialog only. The top-bar snap control is gone. Play is visible but disabled, with a tooltip saying it is coming. Export and Share are live.

### Naming, gallery, export, share

A scene stores `name`, `createdAt` and `updatedAt`. Scenes saved before those fields existed load with a date name. The gallery at `/canvases` lists canvases newest first, with a thumbnail made after the save has settled (idle, separate from the save). A missing thumbnail shows the name on the background pattern. `+ New` asks for a name, background and theme; those last two become the remembered defaults. Cards can rename, duplicate, export, share and delete. Delete asks once more in the menu.

Export opens a sheet from the Export button. It frames the ink of every stroke, expanded by half the peak width, plus 32px. That padding is 96px at 3×. There is no viewport or page-size choice, and an empty canvas disables Export and Share. PNG is 1×, 2× or 3×. SVG is rebuilt from the scene: a solid stroke is a filled path, a dot is a circle, a dash is a path with round caps. PDF is one page of those same paths at 1×. JSON is the serializer and re-imports. The file uses the canvas theme — background, pattern and ink — with no theme control in the sheet. PNG and SVG can be transparent, which drops the fill and the pattern. Scale and background rows are hidden for the formats they do not apply to. The filename is the slug of the name plus the created date.

Share requires a signed-in owner. The scene is gzipped, then AES-GCM encrypted in the browser. Storage receives the IV and ciphertext under a random id. Firestore stores the owner, name, expiry and `revoked`. The link is `/s/:id#k=<key>`. The fragment is not sent to the server. Expiry is 24 hours, 7 days, 30 days or never, default 7 days. Revoke, from the gallery's Links list, sets `revoked`. The API server deletes expired and revoked blobs hourly. `/s/:id` is its own page: it decrypts, pans and zooms, and can write a copy into the visitor's IndexedDB. It does not load the editor. A missing key or a failed decrypt says the link is incomplete or corrupted. A revoked link says it has been turned off.

### Not in the canvas

Zones, simulation, auto-layout, obstacle-avoiding routing, text editing, sticky notes, frames, live motion, laser, replay and video export, find, command palette, ink-to-shape conversion, hand-drawn rendering, position smoothing on solid strokes. A port dropped on empty canvas can place a Basic shape and its connector. The rail's kind buttons open a chip panel. Dragging a chip onto the canvas places it, and so does tapping a chip and then the canvas. A Basic shape opens the editor on its title; every other kind opens it on the detail. Enter and a click away keep the text, and Esc restores both fields. A second tap on the same node within 320ms opens that editor on the title. A second tap on a connector opens its label at the path midpoint. An empty label is removed. A tap on empty canvas clears the count. A selected node, connector, or group of nodes shows a toolbar: rename, duplicate, delete, align, connector style, and label. Icon and kind stay on that toolbar and are disabled until those controls exist. Connect starts a mode: the source gets a dashed green outline, the Connect button stays pressed, and the next tap on another node draws the connector. Ports hide while that mode is on. Esc, a tap elsewhere, a second press, or a tool change cancels it. The rail's Connector button starts the same mode. Real-time collaboration has never existed.

---

## Assets kept as data

Not wired into the canvas. Neither file imports anything.

**Icons** — `src/assets/icons/icons.ts`: outline paths on a 24×24 viewBox at 1.6px stroke, no fills. The shell's icons come from here. `docs/icon-sheet.html` shows them all on one sheet (`node scripts/icon-sheet.mjs` regenerates it).

**Component registry** — `src/data/components.ts`: 60 architecture components. Nothing imports it. `src/data/assets.test.ts` checks it against this table:

| Group | Components |
| --- | --- |
| **Compute** | Client, Laptop, Phone, CDN, API Gateway, Load Balancer, Server, Workers, Function, Queue, Kafka, Storage, Event Bus, Users, Orders, Inventory, Auth, Monitor, FCM |
| **Cloud** | Cloud, AWS, S3, Azure, GCP, Cloudflare, Oracle Cloud, DigitalOcean, Alibaba |
| **Cache** | Cache, Redis, Memcached, ElastiCache, Hazelcast, KeyDB |
| **Database** | Database, Postgres, MySQL, MongoDB, DynamoDB, Cassandra, SQLite, SQL Server, Oracle DB, Snowflake, BigQuery, Cosmos DB, Elasticsearch, Neo4j |
| **Payments** | Payments, Stripe, PayPal, Razorpay, Square, Apple Pay, Google Pay, Adyen, Visa, Mastercard, Amazon Pay, UPI |

---

## Account and subscription

Unchanged by the reset.

- **Sign in with Google** (Firebase Auth) is required to open the canvas in production. The sign-in dialog lists what is stored (name and email, subscription status and period end) and what never is (drawings, card details).
- **Account** (top-bar menu) shows the plan and period end.
- **Razorpay** subscriptions, with a server webhook that verifies signatures (`server/`). Prices on the landing page: Pro ₹299/month or ₹2,999/year, inclusive of GST.
- Drawings never leave the device.

The landing page sells Pro on video replay, which the canvas no longer has. That mismatch is known and is frozen with the marketing site.

---

## Marketing site

Frozen. Landing (`/`), campaign pages (`/go/<campaign>`), Learn, privacy, terms, refunds and cancellation, contact. The landing hero and Learn demos run on `src/marketing-engine/`, a frozen copy of the pre-reset engine that only marketing code may import. It is never loaded by `/canvas`.

---

## Tech stack

React 18, TypeScript, Vite 8, Zustand (UI state only), oxlint. Tests use `node:test`.

The canvas is plain TypeScript in `src/canvas/`, with React only for the shell in `src/ui/`.

- **Coordinates:** screen (CSS px, pointer events only), device (dpr px, inside a paint only), world (everything stored). Conversion happens once at the input boundary (`toWorld`), and a paint sets one transform (`applyView`).
- **Scene:** `{ version: 1, name, createdAt, updatedAt, items, viewport }`. `items` is `stroke | node | edge`. A stroke stores world points with pressure `p`, time `t` (ms since `t0`) and tilt `alt` per sample, plus `t0` and `t1`, kept for replay. A node stores a world top-left, a kind, an icon key or null, a title and a detail, at a fixed 192×30. It draws as a square chip with no fill: a 1px `--line-2` border, a 6px kind swatch at `x+10`, a 13px icon at `x+24` when one is set, an 11px title and a 9px mono detail. No icon starts the title at `x+24`. No detail centres the title. An edge stores two node ids, a style (`sync`, `async`, `data`) and a label — never a path. It draws as an orthogonal wire with 14px stubs and 2px elbows, recomputed from the two nodes on every paint, including while they are dragged. Sync is a solid `--wire`, async is a 3-3 dash in `--wire-2`, and data is 2.1px `--c-data`. A label sits in a paper-filled chip at the path midpoint. A second tap on a node opens its editor. A second tap on a connector opens its label at the path midpoint, and an empty value removes the label. The connector is hit by a 12px stroke along its live route. Hovering a node with a fine pointer, or selecting it with a coarse one, shows four ports. Dragging a port pins that side; dropping on another node's body leaves the far side automatic, and dropping on one of its ports pins that side too. The chip interior still selects and moves. Dropping a port on empty canvas opens the eleven Basic shapes. Picking one places that node, centred on the drop and snapped to the 8px grid, and a sync connector from the port, as one undo entry. Esc or a click outside the grid places nothing. Version stays 1; a file from before nodes existed still loads. Select clicks a node, shift-click toggles it, a drag on empty canvas marquees, and Esc clears. Dragging a node moves the whole selection in world space: the dragged node's top-left snaps to the 8px grid, and any edge within 6px of another node's left, centre, or right — or the same vertically — snaps there instead and draws a magenta guide through that edge. One undo entry covers the gesture. The rail's kind buttons place chips by a drag or by a tap then a tap on the canvas. A Basic shape edits its title; every other kind edits its detail. A second tap on a node opens that editor again.
- **Layers:** two canvases. **Paper** holds committed strokes; **wet** holds the stroke being drawn (`desynchronized: true`). On pen-up the stroke is committed, drawn onto paper, then wet is cleared — in that order.
- **Paint:** stroke outlines are built once per stroke in world units and cached. Pans move the paper's pixels and draw only the newly exposed edges; zooms show a resampled frame and redraw crisp 150ms after the view settles. 2,000 strokes pan at 60fps on integrated graphics.

Dependencies: `react`, `react-dom`, `zustand`, `firebase`. `perfect-freehand` and `@excalidraw/laser-pointer` remain only for the frozen marketing engine.

### Code map

| Path | Holds |
| --- | --- |
| `src/canvas/coords.ts` | Spaces, `toWorld`/`toScreen`, anchored zoom, zoom clamp |
| `src/canvas/scene.ts` | Scene types, name and timestamps, `serializeScene`/`deserializeScene`, version check |
| `src/canvas/export.ts` | Content bounds, PNG canvas, SVG and PDF |
| `src/canvas/persist.ts` | IndexedDB library, thumbnails, legacy migration |
| `src/share/` | Seal, upload, and the read-only viewer |
| `src/canvas/ink.ts` | `PEN`, width model, dash runs, outline geometry |
| `src/canvas/background.ts` | Background pattern as a world-anchored CSS tile |
| `src/canvas/tilt.ts` | Tilt ↔ altitude conversion, dual read path |
| `src/canvas/render.ts` | Geometry cache, `applyView`, paper and wet paints |
| `src/canvas/surface.ts` | Pointer, wheel and key input; gestures; palm rejection |
| `src/canvas/palm.ts` | Pen-exclusive decisions: draw, pan, drop, never from contact size |
| `src/canvas/eraser.ts` | Whole-stroke hit testing |
| `src/canvas/hit.ts` | Node hit testing in world space. A screen point is converted once with `toWorld` |
| `src/canvas/history.ts` | Command stack |
| `src/canvas/doc.ts`, `persist.ts`, `autosave.ts` | Live scene, IndexedDB, debounced save |
| `src/ui/` | Shell: `TopBar`, `Rail`, `Panel` (+ `panel.ts` state machine), `CanvasView`, account and auth |
| `src/ui/settings.ts`, `PenPopovers.tsx`, `Popover.tsx`, `CanvasModal.tsx` | Pen and canvas choices, storage keys, popovers, canvas dialog |
| `src/_attic/` | Removed code, reference only. Lint forbids importing it; tsconfig excludes it; it is never bundled. |

### Checks

`npx tsc --noEmit -p tsconfig.app.json && npm test && npm run build`. `npm run lint` runs oxlint and `scripts/check-removed.mjs`, which fails if a removed feature's name reappears outside `src/_attic/`, `docs/` and the frozen marketing engine. CI runs lint, typecheck and build.

---

## Brand

Night only.

| Token | Hex | Use |
| --- | --- | --- |
| Paper | `#1a1916` | Canvas |
| UI | `#242320` | Top bar, rail, panel |
| Ink | `#f0ece4` | Strokes and primary text |
| Muted | `#a39e93` | Secondary text, save caption |
| Border | `#3d3b36` | Hairlines |
| Hover | `#2e2c28` | Hover fills |
| Pressed | `#3a3833` | Active tool |
| Accent | `#6965db` | Active tool icon, focus ring, selection box |

Type: IBM Plex Sans for UI, IBM Plex Mono for the save caption, zoom percentage and property values.

The mark is a cream infinity on Night with one accent particle on the upper-right loop. Icon files live in `public/`. The footer credit is Techlapse.

---

## Constraints

- Describe only what is in this file. Do not present the landing page's feature list as the app's.
- No collaboration, teams, cloud sync, or share links.
- Google sign-in is required to open the canvas in production.
- drawLapse is not Excalidraw, not based on it, and not a tldraw fork.
- Pre-release: no fake social proof.
