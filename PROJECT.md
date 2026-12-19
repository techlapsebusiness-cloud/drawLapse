# drawLapse — project brief

This file describes what exists in the repository today. It is not a roadmap. If something is not written here, it does not exist in the app.

---

## State of the product

The canvas is a local-first **pencil, eraser, and architecture-diagram** surface. Nodes, connectors, inline editing, placement, selection, move, icon and kind pickers, live arrows, and replay video are in the app. The tag `pre-reset` marks the code before the earlier reset. Older diagram extras that stayed out of this rebuild — zones, simulation — remain in `src/_attic/` as unimportable reference.

The marketing site, the Google sign-in, and the Razorpay subscription were **not** touched by the reset. The landing page and the Learn pages still describe the pre-reset product (live diagrams, video replay, Arch mode). That copy is frozen and currently overstates the app; do not quote it as a feature list.

| Field | Value |
| --- | --- |
| **Product name** | drawLapse |
| **Studio / publisher** | Techlapse |
| **HTML title** | drawLapse |
| **Stage** | Pre-release. No launch numbers, customers, or social proof. |
| **Canvas URL** | `/` is the dashboard, signed in or out. `/c/:id` is the editor. `/s/:id` is a read-only shared canvas. `/landing` is the marketing page. Old `/canvas` and `/canvases` URLs rewrite onto these. |
| **IndexedDB** | database `drawlapse-canvas` version 4, stores `scenes` (one record per canvas id), `thumbs` (webp blobs), `records` (`deletedAt`), `meta` (`active`). A legacy record at key `current` is moved onto its own id on open. Soft-deleted canvases stay in Trash for 30 days. |
| **Document name** | Date by default, `Canvas 18 Dec`. Click the title to rename. Empty reverts to the date. Max 80 characters. |

---

## The canvas

### Tools

| Tool | Key | What it does |
| --- | --- | --- |
| Select | V | The resting tool. Click a stroke, a node, or a connector. A stroke opens Properties. A node or connector shows the selection toolbar. Click empty paper to deselect. Ports start a connector. An armed chip places on the next canvas press. Opening the library, arming a chip, placing, connecting, and committing text leave Select selected. |
| Pan | H | Drag to move the view. |
| Pencil | P | Draws. Sticky until another tool is chosen. |
| Eraser | E | Deletes every stroke it touches, whole. It never cuts a stroke, and it leaves nodes and connectors alone. |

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

### Nodes

A node is a chip at a fixed **192×30** world units. Importance is position. There is no resize. `x` and `y` are the top-left in world space.

| Field | Meaning |
| --- | --- |
| `kind` | `basic`, `client`, `edge`, `compute`, `data`, `cache`, or `msg` |
| `icon` | A key into the icon registry, or `null` for no icon |
| `title` | The name on the chip |
| `detail` | Runtime facts only. An empty string draws no detail line |

The chip has square corners, no fill, and a 1px `--line-2` border. A 6px kind swatch sits at `x+10`. A 13px icon, when one is set, sits at `x+24` and is tinted to the kind. The title is 11px/500. The detail is 9px mono. With no icon the title starts at `x+24`. With no detail the title is vertically centred; with a detail the title sits at `y+11` and the detail at `y+22`.

Kind colours are the same on Night and Paper: basic `#8a8478`, client `#7d9a6a`, edge `#c4a15a`, compute `#6e8caf`, data `#8b7cb8`, cache `#c47a64`, msg `#5fa8a0`.

A file from before nodes existed still loads. Scene version stays 1. An unknown kind is rejected.

### Connectors

A connector stores two node ids, never coordinates, so a move cannot leave a stale path. `fromSide` and `toSide` are `left`, `right`, `top`, `bottom`, or `null`. Null re-picks the side from the two nodes' positions; a set side stays pinned. Style is `sync`, `async`, or `data`. `label` is a string; an empty string draws nothing.

The wire is orthogonal, with 14px stubs and 2px elbows. The elbows are applied at draw time; stored corners stay sharp. The path is recomputed from the live node positions on every paint, including while a node is dragged. Sync is a 1.5px solid `--wire`. Async is a 1.5px 3-3 dash in `--wire-2`. Data is 2.1px `--c-data`. A filled arrowhead sits on the target end, 8px long. A label sits in a paper-filled chip at the path midpoint, 9px IBM Plex Sans, with 4px padding.

A null side uses the facing side of the chip: horizontal when the other node is more sideways than above or below, otherwise vertical. A connector whose node id is missing stays in the file and is skipped at paint. An old edge with no sides loads both as null. An unknown style or side is rejected.

Hit testing uses a transparent 12px stroke along the live route. That width is screen px, divided by zoom.

### The Basic kind

`basic` is the first kind in the rail, with a neutral grey accent and eleven plain shapes: Plain box (no icon), Box, Circle, Diamond, Actor, Server, Cloud, Component, Service, Network, Layer.

The other kinds are the component registry, split so every one of the 60 icons appears once:

| Kind | Count |
| --- | --- |
| Basic | 11 |
| Clients | 4 |
| Edge | 16 |
| Compute | 16 |
| Data | 14 |
| Caching | 6 |
| Messaging | 4 |

Any node's icon and kind are editable from the selection toolbar. Icon opens a grid of every registered icon plus `none`. The grid is the icon registry minus the UI icons. Kind opens the seven kinds as swatches. A kind change keeps the icon. Either change is one undo.

### Placement

Three paths place a node.

- **Drag.** Drag a chip from the library panel onto the canvas.
- **Arm and tap.** Tap a chip, then tap the canvas.
- **Quick add.** Drag a port onto empty canvas and pick from the eleven Basic shapes. That places the node and a sync connector from the port, as one undo entry. The node is centred on the drop and snapped to the 8px grid. Esc or a click outside the grid places nothing. Quick add leaves the editor closed.

A library placement creates the node only, then opens the editor. A Basic shape opens it on the title. Every other kind opens it on the detail.

### Editing

The editor sits over the node, with title and detail both shown. The field that opened is focused with its text selected. `Tab` switches fields. `Enter` commits and returns focus to the canvas. `Esc` restores both fields. A click away commits. A canvas click that commits the editor continues into the current tool, so a drag or the next placement starts on that same press. A drag that starts on the open node editor commits the text and moves the node.

A second tap on the same node within 320ms opens the editor on the title. The same count on a connector opens its label at the path midpoint. An empty label is removed. A tap on empty canvas, a stroke, a port, a drag, or a marquee clears the count, so tap, empty, tap leaves the editor closed. The trigger is that 320ms tap count.

Rename on the node toolbar opens the node editor. Label on the connector toolbar opens the label editor. Enter on a single selected node opens the title; Enter on a selected connector opens the label.

### Selection and move

Click selects. Shift-click toggles a node. A drag on empty canvas marquees; a shift-marquee adds. Esc clears. An empty click clears. A drag that starts on a node moves the selection.

Dragging moves the whole node selection. The dragged node's top-left snaps to the 8px grid. An edge within 6px of another node's left, centre, or right — or the same vertically — snaps there and draws a magenta guide `#ff2bd6` through that edge. Positions change in place during the drag; the document is notified once, on release. One undo entry covers the gesture. `pointercancel` and Esc during a drag restore the origins and leave the scene unchanged.

Arrow keys nudge the selected nodes by 8px, and Shift by 80px. A held arrow is one undo. Delete removes the selection. A node takes every connector attached to it, and that cascade is one undo entry. Duplicate offsets copies by 24px and selects them, and copies a connector when both of its ends are selected. Align sets every selected node's `x` to the leftmost.

### Ports and connect mode

Hovering a node with a fine pointer, or selecting it with a coarse one, shows four ports. The visible dot is 4px on a fine pointer and 5px on a coarse one. The hit radius is 15px and 20px, kept in screen px. A point strictly inside the chip belongs to the chip, so the interior still selects and moves.

Dragging a port to another node draws a sync connector with an empty label. The start side is pinned. Dropping on the target's body leaves the far side automatic. Dropping on one of the target's ports pins that side too. A drop on the source node itself is ignored. `pointercancel` and Esc during the drag cancel with no connector. Dropping on empty canvas opens quick add. While the wire is dragged, paper stays still and the live layer redraws the source node's connectors and the preview. Pointer moves store the point and one animation frame routes and hit-tests. Over empty canvas the preview is dashed. Hovering a target highlights that node and snaps the wire to the route it will commit. The same live-layer rule applies when a node is dragged: only that selection and its connectors leave paper.

Connect mode is the other path. Select a node, press Connect, then tap any other node. The button stays pressed, the source gets a dashed green outline, and ports hide while the mode is on. The new connector leaves both sides automatic. Esc, a tap on the source, a tap elsewhere, a second press of Connect, or a tool change cancels it. The rail's Connector button and the L key start the same mode. With nothing selected, Connector waits for the first node tap.

### Selection toolbar

The toolbar floats above a node selection and below a selected connector, clamped inside the canvas.

```
node:       [rename] [icon] [kind] │ [connect] [duplicate] │ [delete]
connector:  [sync][async][data] │ [label] [delete]
two nodes:  [trace] [align] [duplicate] │ [delete]
multiple:   [align] [duplicate] │ [delete]
```

It hides while the editor is open, and while dragging, marqueeing, or dragging a port. It stays visible during connect mode so Connect can be pressed again. A capture-phase `pointerdown` on the canvas host returns when the picker or the toolbar contains the target, then closes an open picker.

### Undo

A command stack of inverse operations: `add`, `remove`, `move`, `text`, `label`, `style`, and `look`. One entry per gesture. A stroke add is one entry. An erase gesture is one `remove` of every stroke it touched. A node placed with its connector is one `add`. Deleting a node and every connector attached to it is one `remove`. A held arrow key is one nudge. A text edit, a label, a connector style, and an icon or kind change are each one entry. The stack stores inverse operations. A new action clears redo.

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
- **Rail:** Select · Pan · Pencil · Eraser ─ Basic · Clients · Edge · Compute · Data · Caching · Messaging ─ Connector · Zone ─ colour · size · style ─ canvas. Zone is visible and disabled. Below 600px the seven kind buttons collapse to one Components button, which opens the library on Basic.
- **Panel:** one context. Properties of the selected stroke (type, colour, width, style, opacity, point count, time to draw), or the chip library for the open kind. Hidden when nothing is selected and no library is open. Selecting a node or connector closes Properties and leaves an open library. There is no permanent pencil panel: pen options live in the rail.

Kind buttons are 38px cells with an 8px kind swatch and a count badge. The active kind tints to its colour. Tapping the active kind closes the panel. The rail scrolls.

**Rail state cells.** The colour cell is a filled square; the size cell is a stroke at the current width; the style cell is the current pattern. Size and style are drawn by the page's own outline and dash code (`paintPreview`), so a cell cannot disagree with the ink. Each opens a popover:

- Popovers sit against the rail's right edge, level with their trigger, clamped 6px inside the canvas, and never over its centre. Widths: colour 260, size 250, style 214 (touch: 308, 298, 214, to fit the 32px swatches and 46px cells).
- Picking a style closes it; picking a size, opacity or colour keeps it open. Tapping the open trigger closes it; Esc closes it.
- There is no scrim. A capture-phase `pointerdown` listener on `document` closes the popover and lets the same event through, so the pen-down that dismisses it also draws.

**Canvas settings** (the canvas button) is a centred 320px dialog, closed by Esc, × or a tap outside. Background none/dots/grid/lines, spacing 14/22/32/44, contrast 25/50/75/100 %, snap, theme Night/Paper, finger draws off/on (default off); every choice shows a real preview. The background is a CSS SVG tile on the canvas host, anchored to world space; below 9 screen px it doubles its spacing. It is not a third canvas. On Paper, strokes in Night's default ink draw in Paper's, and the reverse; saved colours do not change.

**Look.** Every corner is square. Cells are squares with a 1px `--line-2` border, no fill, and an accent border when on. Values are IBM Plex Mono. No sliders, toggles, round dots, or shadows on controls. Sizes branch on `pointer: coarse` only: rail 52/60, cell 38/46, icon 18/20, swatch 26/32.

**Keys.** V H P E tools · L connector · 1–4 style · `[` `]` size · Esc closes. Arrow keys nudge the selected nodes by 8px, and Shift by 80px. Enter opens the editor on a single node or connector. Delete removes the selection, and a node takes its connectors with it.

**Remembered** in `localStorage`: `ic-pen-style`, `ic-pen-size`, `ic-pen-color`, `ic-pen-opacity`, `ic-pen-recent`, `ic-canvas-pattern`, `ic-canvas-gap`, `ic-canvas-contrast`, `ic-canvas-snap`, `ic-finger-draws`, `ic-theme`. A value that is not one of the choices falls back to its default. `penSeen` is not among them.

Snap lives in the canvas dialog only. The top-bar snap control is gone. Play walks the diagram: nodes stay visible, and connectors draw in flow order from the sources, head leading, staggered and capped. Stroke timestamps stay in the file and Play does not read them. Esc stops a replay. Selecting a connector runs marching dashes toward the head. Two selected nodes with a directed path show Trace, which dims everything off the path and sends a pulse along it. `prefers-reduced-motion` turns flow off and makes draw-on a cut. Export and Share are live.

### Dashboard, naming, export, share

A scene stores `name`, `createdAt` and `updatedAt`. Scenes saved before those fields existed load with a date name. The dashboard at `/` lists live canvases newest first, with a thumbnail made after the save has settled (idle, separate from the save, stored as a webp blob). A missing thumbnail shows the name on the background pattern. New canvas opens a dated canvas. Cards can open, rename, duplicate, export, share and delete. Search appears once there are more than twelve canvases.

Delete names the canvas and states that any share link for it stops working, then sets `deletedAt`. Trash lives in Settings: Restore or Delete permanently. Permanent delete and the 30-day purge also revoke share links for that canvas. Soft-deleted canvases do not count toward the Free quota.

### Plan, limits, billing

The client never writes `plan` or `status`. Firestore `/users/{uid}` is readable by the owner and rejects every client write. The Razorpay webhook and the session routes write that doc on the server. Signed out, or no user doc, is Free.

Free keeps `FREE_LIMIT` (2) canvases editable: the two most recently modified live canvases. Extra canvases stay on the device, stay on the grid with a lock badge, and open read only. Nothing is deleted or hidden for being over the limit. Make this one editable touches that canvas so it becomes one of the two most recently modified. Soft-deleted canvases do not count. The quota reads from the first canvas (`1 of 2 canvases used`). At the limit, New canvas and Duplicate open the paywall.

Every tool and component stays on Free. PNG export stays on Free. Share links, SVG, PDF, and replay video are Pro.

A local canvas count is a convention, not a wall: the drawings live in IndexedDB on the user's machine. Share links are the feature the server can refuse. Cloud sync is the enforceable Pro feature this product does not have yet.

Upgrade requires Google sign-in, then Razorpay subscription checkout. The client callback does not unlock Pro. The UI shows Activating until the user doc says Pro. `past_due` keeps Pro until `currentPeriodEnd`, with a banner that the last charge failed. Cancel keeps Pro until the period ends. The plan page states that billing is monthly through Razorpay, notified 24 hours before each charge, and cancellable with access to the end of the paid period.

Delete account removes the account, the subscription and share links. Local canvases on the device stay. Export everything writes a zip of scene JSON files, each carrying `version`.

Export opens a sheet from the Export button. It frames every stroke, node, and connector, plus 32px. That padding is 96px at 3×. There is no viewport or page-size choice, and a canvas with nothing to frame disables Export and Share. PNG is 1×, 2× or 3×, and draws strokes, nodes, and connectors. SVG and PDF use the same item list: a solid stroke is a filled path, a dot is a circle, a dash is a path with round caps, a node is the chip, a connector is the routed wire, its arrowhead, and its label. SVG embeds IBM Plex Sans and Mono. PDF is one page at 1×, sized from those bounds. Non-finite bounds throw rather than falling back to the viewport. WEBM is the replay, painted frame by frame with the same `drawLive(t)` the canvas uses. JSON is the serializer and re-imports, including nodes and connectors. The file uses the canvas theme — background, pattern and ink — with no theme control in the sheet. PNG and SVG can be transparent, which drops the fill and the pattern. Scale and background rows are hidden for the formats they do not apply to. The filename is the slug of the name plus the created date.

Share requires a signed-in owner. The scene is gzipped, then AES-GCM encrypted in the browser. Storage receives the IV and ciphertext under a random id. Firestore stores the owner, name, expiry and `revoked`. The link is `/s/:id#k=<key>`. The fragment is not sent to the server. Expiry is 24 hours, 7 days, 30 days or never, default 7 days. Revoke, from Plan, sets `revoked`. Share create is refused unless the owner's user doc is Pro. The API server deletes expired and revoked blobs hourly. `/s/:id` is its own page: it decrypts, pans and zooms, draws strokes, nodes, and connectors, and can write a copy into the visitor's IndexedDB. It does not load the editor. A missing key or a failed decrypt says the link is incomplete or corrupted. A revoked link says it has been turned off.

### Not in the canvas

Zones, simulation, auto-layout, obstacle-avoiding routing, sticky notes, frames, laser, find, command palette, ink-to-shape conversion, hand-drawn rendering, position smoothing on solid strokes. Real-time collaboration has never existed.

---

## Assets kept as data

Neither file imports anything.

**Icons** — `src/assets/icons/icons.ts`: outline paths on a 24×24 viewBox at 1.6px stroke, no fills. The shell's icons and the node chips come from here. `docs/icon-sheet.html` shows them all on one sheet (`node scripts/icon-sheet.mjs` regenerates it).

**Component registry** — `src/data/components.ts`: 60 architecture components. `src/canvas/catalog.ts` maps each one onto a library kind. `src/data/assets.test.ts` checks the registry against this table:

| Group | Components |
| --- | --- |
| **Compute** | Client, Laptop, Phone, CDN, API Gateway, Load Balancer, Server, Workers, Function, Queue, Kafka, Storage, Event Bus, Users, Orders, Inventory, Auth, Monitor, FCM |
| **Cloud** | Cloud, AWS, S3, Azure, GCP, Cloudflare, Oracle Cloud, DigitalOcean, Alibaba |
| **Cache** | Cache, Redis, Memcached, ElastiCache, Hazelcast, KeyDB |
| **Database** | Database, Postgres, MySQL, MongoDB, DynamoDB, Cassandra, SQLite, SQL Server, Oracle DB, Snowflake, BigQuery, Cosmos DB, Elasticsearch, Neo4j |
| **Payments** | Payments, Stripe, PayPal, Razorpay, Square, Apple Pay, Google Pay, Adyen, Visa, Mastercard, Amazon Pay, UPI |

---

## Account and subscription

- **Sign in with Google** (Firebase Auth) is required to upgrade, share, or delete an account. The dashboard and local canvases open signed out.
- **Account** (dashboard top bar) shows the plan badge, Plan & billing, Settings, and Sign out.
- **Plan** lives in Firestore `/users/{uid}` and is read-only to the client. Only the server writes `plan` and `status`.
- **Razorpay** subscriptions, with a server webhook that verifies signatures (`server/`). Pro is ₹299/month. The client waits for the user doc after checkout.
- Drawings stay on the device. A shared link uploads an encrypted copy; the key stays in the link.

The landing page still describes the pre-reset live diagrams. The canvas replay is Play, Trace, and a WEBM of that same `drawLive(t)`. Marketing copy stays frozen.

---

## Marketing site

Frozen. Landing (`/landing`), campaign pages (`/go/<campaign>`), Learn, privacy, terms, refunds and cancellation, contact. The landing hero and Learn demos run on `src/marketing-engine/`, a frozen copy of the pre-reset engine that only marketing code may import. It is never loaded by `/` or `/c/:id`.

---

## Tech stack

React 18, TypeScript, Vite 8, Zustand (UI state only), oxlint. Tests use `node:test`.

The canvas is plain TypeScript in `src/canvas/`, with React only for the shell in `src/ui/`.

- **Coordinates:** screen (CSS px, pointer events only), device (dpr px, inside a paint only), world (everything stored). Conversion happens once at the input boundary (`toWorld`), and a paint sets one transform (`applyView`). Hit tests, snap, and port positions are world space.
- **Scene:** `{ version: 1, name, createdAt, updatedAt, items, viewport }`. `items` is `stroke | node | edge`, in paint order. A stroke stores world points with pressure `p`, time `t` (ms since `t0`) and tilt `alt` per sample, plus `t0` and `t1`, kept for replay. Nodes and connectors are described above. Serialize key order is fixed. Version stays 1; a file from before nodes existed still loads.
- **Layers:** three canvases. **Paper** holds committed strokes, nodes, and static connectors; **live** holds animated connectors, replay, and the path pulse; **wet** holds the stroke being drawn (`desynchronized: true`). On pen-up the stroke is committed, drawn onto paper, then wet is cleared — in that order. Animation is a function of time, `drawLive(ctx, scene, t)`, so a video frame matches the canvas.
- **Paint:** stroke outlines are built once per stroke in world units and cached. Pans move the paper's pixels and draw only the newly exposed edges; zooms show a resampled frame and redraw crisp 150ms after the view settles. 2,000 strokes pan at 60fps on integrated graphics. Hairline chrome — selection, guides, port dots — is sized in screen px so it stays constant under zoom. Wires and chip borders are world units and scale with zoom.

Dependencies: `react`, `react-dom`, `zustand`, `firebase`. `perfect-freehand` and `@excalidraw/laser-pointer` remain only for the frozen marketing engine.

### Code map

| Path | Holds |
| --- | --- |
| `src/canvas/coords.ts` | Spaces, `toWorld`/`toScreen`, anchored zoom, zoom clamp |
| `src/canvas/scene.ts` | Scene types, name and timestamps, `serializeScene`/`deserializeScene`, version check |
| `src/canvas/export.ts` | Content bounds, PNG canvas, SVG and PDF |
| `src/canvas/persist.ts` | IndexedDB library, thumbnails, trash, legacy migration |
| `src/canvas/quota.ts` | Free limit, most-recently-modified editable set |
| `src/plan.ts`, `src/planModel.ts` | Firestore user doc, Pro until period end |
| `src/ui/Dashboard.tsx` | Dashboard, plan, settings, paywall |
| `src/share/` | Seal, upload, and the read-only viewer |
| `src/canvas/ink.ts` | `PEN`, width model, dash runs, outline geometry |
| `src/canvas/background.ts` | Background pattern as a world-anchored CSS tile |
| `src/canvas/tilt.ts` | Tilt ↔ altitude conversion, dual read path |
| `src/canvas/render.ts` | Geometry cache, `applyView`, paper and wet paints, chips and wires |
| `src/canvas/motion.ts` | Path length, draw-on, flow offset, reveal order, path finding |
| `src/canvas/live.ts` | Live session, `drawLive`, paper hide and dim |
| `src/canvas/video.ts` | Replay video, one `drawLive(t)` frame at a time |
| `src/canvas/chip.ts` | Chip layout and kind colours |
| `src/canvas/route.ts` | Orthogonal routes, ports, path midpoint |
| `src/canvas/catalog.ts` | Basic shapes and the library split of the component registry |
| `src/canvas/place.ts` | Panel placement and the title-versus-detail editor rule |
| `src/canvas/editor.ts` | Inline node and label editor session |
| `src/canvas/tap.ts` | 320ms tap count |
| `src/canvas/connectMode.ts` | Connect mode |
| `src/canvas/diagramSel.ts` | Node and connector selection |
| `src/canvas/diagramAct.ts` | Duplicate, align, nudge, delete, style, icon, kind |
| `src/canvas/pickerIcons.ts` | Icon picker: registry minus UI icons, plus none |
| `src/canvas/surface.ts` | Pointer, wheel and key input; gestures; palm rejection |
| `src/canvas/palm.ts` | Pen-exclusive decisions: draw, pan, drop, never from contact size |
| `src/canvas/eraser.ts` | Whole-stroke hit testing |
| `src/canvas/hit.ts` | Node, stroke, and connector hit testing in world space. A screen point is converted once with `toWorld` |
| `src/canvas/select.ts` | Marquee, grid snap, alignment snap |
| `src/canvas/history.ts` | Command stack |
| `src/canvas/doc.ts`, `persist.ts`, `autosave.ts` | Live scene, IndexedDB, debounced save |
| `src/ui/` | Shell: `TopBar`, `Rail`, `Panel` (+ `panel.ts` state machine), `CanvasView`, `DiagramBar`, `DiagramPicker`, `NodeEditor`, `QuickAdd`, account and auth |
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
- No collaboration, teams, or cloud sync of drawings. A share link is an encrypted blob the server cannot read.
- Google sign-in is required to upgrade, share, or delete an account. Local canvases open signed out.
- The client never writes `plan` or `status`. A Free canvas limit is a client convention; share links are the server-enforced Pro feature.
- drawLapse is not Excalidraw, not based on it, and not a tldraw fork.
- Pre-release: no fake social proof.
