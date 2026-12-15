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
| **Canvas URL** | `/canvas` (production requires Google sign-in; `vite dev` skips it) |
| **IndexedDB** | database `drawlapse-canvas`, store `scenes`, key `current` |
| **Document name** | `Untitled` (fixed; there is one document) |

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

One pen, no presets, one color (`#f0ece4`), nominal width 2.4 screen px at the zoom the stroke starts at.

`PEN = { thinning: 0.60, taperIn: 6, taperOut: 10, speed: 0.28, tilt: 0.42 }`

- **Width** comes from pressure (through a smoothstep, floored so the lightest touch still marks), speed (fast thins, measured in nib widths per ms so zoom does not change it), and tilt (laying the pencil over widens it). Starts and ends taper.
- **Positions are never filtered.** Every sample is stored where it was drawn. The only drop is a sample closer than 0.18 screen px to the previous one. Curves between samples are drawn with a render-only spline; stored points are unchanged.
- A tap is a dot. There is no minimum point count.
- Coalesced pointer events are all used. Predicted events are drawn on the wet layer only and never stored.
- Tilt reads `tiltX`/`tiltY` when present, otherwise `altitudeAngle`, otherwise upright. Mouse and touch are always upright.
- `pointercancel` ends a stroke exactly like `pointerup`.

### Eraser

Whole strokes only. Reach is 8 screen px plus half the stroke's width. Fast swipes are sampled along their path so nothing between two pointer events is skipped. Strokes disappear as the eraser touches them; the whole gesture is one undo step.

### Undo

A command stack: `add` (one stroke) and `remove` (every stroke one erase gesture touched, with original positions). One entry per gesture. No scene snapshots. A new action clears redo.

### Pan and zoom

- Two-finger drag pans; pinch zooms, anchored between the fingers.
- Space + drag pans with any tool. Trackpad scroll pans. Ctrl/⌘ + wheel (and trackpad pinch) zooms, anchored at the pointer.
- Zoom range 10%–800%. The zoom cluster (−, percentage, +) sits bottom-right; the percentage resets to 100%. Its buttons zoom around the centre of the view.
- Palm rejection: touches are ignored while a pen is down and for 700ms after it lifts. Once a pen has been seen, one finger no longer draws; two fingers still pan and pinch.

### Saving

Autosave to IndexedDB 800ms after the last change. The top bar shows the state as a small mono caption — `Saved`, `Saving…`, `Unsaved`, `Save failed`, or `Not saving: newer file` — never a toast. A stored scene with a different `version` is not loaded or overwritten.

### Shell

Three surfaces: **top bar**, **rail**, **panel**.

- **Top bar:** menu (Account) · `Untitled` · save caption · Undo · Redo · Snap │ Export · Share · Play.
- **Rail:** Select · Pan ─ Pencil · Eraser ─ Settings.
- **Panel:** Properties of the selected stroke (type, color, width, point count, time to draw). Hidden when nothing is selected.

Snap, Export, Share, Play, and Settings are visible but disabled, each with a tooltip saying it is coming. They do nothing yet.

### Not in the canvas

Shapes, arrows and connectors, text, sticky notes, frames and zones, architecture components, live motion, laser, replay and video export, page export, find, command palette, multiple documents, JSON files, themes, color and width choice, ink-to-shape conversion, hand-drawn rendering, position smoothing. Collaboration, cloud sync, and share links have never existed.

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
- **Scene:** `{ version: 1, items, viewport }`. `items` is a union with one member today, `stroke`. A stroke stores world points with pressure `p`, time `t` (ms since `t0`) and tilt `alt` per sample, plus `t0` and `t1`, kept for replay.
- **Layers:** two canvases. **Paper** holds committed strokes; **wet** holds the stroke being drawn (`desynchronized: true`). On pen-up the stroke is committed, drawn onto paper, then wet is cleared — in that order.
- **Paint:** stroke outlines are built once per stroke in world units and cached. Pans move the paper's pixels and draw only the newly exposed edges; zooms show a resampled frame and redraw crisp 150ms after the view settles. 2,000 strokes pan at 60fps on integrated graphics.

Dependencies: `react`, `react-dom`, `zustand`, `firebase`. `perfect-freehand` and `@excalidraw/laser-pointer` remain only for the frozen marketing engine.

### Code map

| Path | Holds |
| --- | --- |
| `src/canvas/coords.ts` | Spaces, `toWorld`/`toScreen`, anchored zoom, zoom clamp |
| `src/canvas/scene.ts` | Scene types, `serializeScene`/`deserializeScene`, version check |
| `src/canvas/ink.ts` | `PEN`, width model, outline geometry |
| `src/canvas/tilt.ts` | Tilt ↔ altitude conversion, dual read path |
| `src/canvas/render.ts` | Geometry cache, `applyView`, paper and wet paints |
| `src/canvas/surface.ts` | Pointer, wheel and key input; gestures; palm rejection |
| `src/canvas/eraser.ts` | Whole-stroke hit testing |
| `src/canvas/history.ts` | Command stack |
| `src/canvas/doc.ts`, `persist.ts`, `autosave.ts` | Live scene, IndexedDB, debounced save |
| `src/ui/` | Shell: `TopBar`, `Rail`, `Panel` (+ `panel.ts` state machine), `CanvasView`, account and auth |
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
