# drawLapse — Project brief for Claude

Paste this entire file into Claude. Then either say which artifact you want (landing page, favicon, OG image, wordmark, etc.) or copy one of the prompt templates at the end.

**This file is the only source of truth.** Do not invent features, users, or brand claims that are not written here.

---

## How to use this file

1. Paste the whole document into Claude.
2. Ask for one artifact at a time, or use a prompt from [Ready-to-copy Claude prompts](#ready-to-copy-claude-prompts).
3. If Claude proposes copy or visuals that conflict with this brief, prefer this brief.
4. Every artifact must treat **live animated diagrams + video replay** as the core feature — not a bullet under export.

Expected app favicon path: `/favicon.svg` (referenced in `index.html`, file not in the repo yet).

---

## Product identity

| Field | Value |
| --- | --- |
| **Product name** | drawLapse |
| **Studio / publisher** | Techlapse |
| **npm package** | `infinitecanvasproject` (private, v0.0.0) |
| **HTML title** | drawLapse |
| **IndexedDB namespace** | `infinite-canvas` |
| **Default document name** | `untitled` |
| **Stage** | Pre-release. Do not claim launch numbers, customers, or “trusted by thousands” unless marked as a placeholder. |
| **Export footer** | `Made with love by Techlapse` (heart color `#c0392b`) |

### Core feature (always lead with this)

**Architecture diagrams that explain themselves.** Draw the system, then play it back as a walkthrough your team actually watches. Arrows carry flowing particles. Components pulse in place. Hit play, then export a short video that replays that same motion — for reviews, slides, and docs. The component library, connectors, and local-first save exist to get a diagram onto the canvas and then out as that walkthrough.

### One-liner

Architecture diagrams that explain themselves. Draw the system, then play it back as a walkthrough. Drawings stay on your device.

### Longer pitch

drawLapse is a browser canvas with a custom engine — not a fork of Excalidraw or tldraw. Its core product is an **architecture walkthrough**: data-flow particles on connectors, motion on the component library, and a **replay** that records that live layer into a short MP4 (or WebM).

You place a system, press **Play live diagram**, and watch the request path move. Then **Export & print → Video** captures the same renderer frame-by-frame. Sign in with Google to open the canvas. Your drawings never leave your device — the account exists only to carry your subscription across devices.

Around that core: the component library, connectors with ports, frames for zones, an annotate pen, IndexedDB autosave, and page export (SVG / PNG / JPEG / PDF / print). Themes are **Night** and a neutral **Paper** light theme. Export defaults to Paper. There is no multiplayer.

### Taglines (use these; do not invent a mismatched voice)

Preferred:

- Architecture diagrams that explain themselves. Draw the system, then play it back as a walkthrough your team actually watches.

Alternates (same voice):

- Draw the system. Play the walkthrough. Export the video.
- Living architecture. Looping replay.
- Place the system. Play the path. Share the video.

### Voice

Capable, calm, maker-friendly. Concise and instructional — slightly warm, not cute, not corporate-stiff. In-app copy uses short imperatives (“Click the canvas to type”, “Hold and drag — the red trail fades, nothing is saved”). Landing copy should sound the same: confident, specific, no hype adjectives. Talk about **motion and replay** in concrete terms (particles on arrows, looping MP4), not “delightful animations.”

---

## Who it is for

| Audience | Why they would use it |
| --- | --- |
| Software engineers and architects | System maps that **show traffic**, not just boxes — then a video replay for the design doc or RFC |
| Technical presenters and educators | Play the live diagram in a talk; laser for emphasis; export a looping MP4 for slides and social |
| Product and engineering teams | Whiteboard a flow, hit play so the room sees data move, export the replay for Slack / Notion |
| Solo creators and consultants | Living diagram + video without a screen-recording setup |
| Stylus and tablet users | Pressure-aware ink, pencil tilt, 2-finger undo / 3-finger redo — then play and export |

Primary hero user for marketing: an engineer who stamps Client → API Gateway → Server → Postgres (+ Redis, Stripe), hits **Play live diagram**, watches particles run the arrows, then **Export video** and drops the looping replay into a talk or post.

Landing pages, icons, and OG images must sell **motion + replay first**. Sketch tools and Arch stamps are how you build the diagram; they are not the headline.

---

## Features (shipped — do not invent more)

### Core: live animated diagrams + replay

This is the product. Lead every landing hero, OG image, and feature list with it. Do not bury it under “whiteboard tools.”

#### 1. Live on the canvas

Toolbar play / pause: **“Play live diagram”** / **“Pause live diagram”**. Default: **on**. Preference stored in `localStorage` (`ic-live`). Animation pauses automatically when the browser tab is hidden.

The renderer keeps motion on its own **live** layer (separate from committed **paper** and in-progress **wet** ink), so the drawing stays sharp while the diagram breathes.

**What moves**

| Element | Motion |
| --- | --- |
| Connectors and arrows | Glowing flow particles travel along the path (~86 world units/s). Short paths get 2 pills; medium 3; long 4. Color matches the stroke. Works on Straight / Curve / Z routes, including rotated arrows. |
| Sketch stamps | Soft elliptical pulse (glow scales and fades, phase unique per stamp). |
| Architecture stamps | Per-kind animation, not a generic pulse. Examples: server blink, queue shuffle, database spin, cache flicker, gateway / load-balancer routing dots, CDN / cloud travel, laptop flash, phone ping, monitor sweep, workers / function activity. |
| Provider logos | Brand-tinted motion on the same live layer — AWS smile travel + cube flash, Azure pane cycle, GCP pulse, Cloudflare travel, Redis bounce, Stripe and other payment marks, Postgres and other databases, etc. |

Live has work when there is at least one connector, arrow, or stamp. UI hint if you try to export video with nothing moving: **“Add arrows or components to see motion in the video.”**

This is **not** a replay of how the user drew (no stroke-by-stroke history playback). It is the diagram itself, running.

#### 2. Replay system (video export)

The replay is how the live diagram leaves the app. **Export & print → Video** records the **same live renderer** frame-by-frame and downloads a short **loop**. Arrows, stamps, and architecture logos stay in motion in the file. Encoding happens in the browser. No screen recording.

Dialog copy: **“Download a short loop of the live diagram. Arrows, stamps, and architecture logos stay in motion.”**

Preview line: `{seconds}s · 30fps · live motion · {width} × {height}`

| Setting | Options |
| --- | --- |
| Source | Entire drawing, Current view, Selection |
| Length | 4 s, 6 s (default), 8 s |
| Size | 1280×720, 1920×1080 (default), 1080×1080 (square / social) |
| Background | Theme (Night) or White |
| Frame rate | 30 fps |
| Action | **Export video** (cancellable; shows frame progress) |

**How replay is produced (accurate, not marketing fluff)**

- Each frame paints the committed scene, then `drawLive` at that timestamp — identical motion to play-on-canvas.
- Client-side encode: WebCodecs + `mp4-muxer` to MP4 when the browser supports it; otherwise MediaRecorder to MP4 or WebM.
- Filename: `{doc-name}-{YYYY-MM-DD}.mp4` (or `.webm`).
- Grid and selection chrome are omitted from the video; only the diagram and live layer.

**What “replay” means in this product**

- Play the living diagram on the infinite canvas.
- Export a seamless loop of that same motion.
- Replay the loop in a deck, README, tweet, or design review — the system still looks alive when the app is closed.

Do not describe replay as: timeline of drawing strokes, multiplayer playback, or cloud-hosted video.

**Page export** (Print / PNG / JPEG / PDF) is secondary: still frames for docs. The motion story is video replay.

---

### Dual modes

| Mode | UI label | What it does |
| --- | --- | --- |
| Architecture | Library | Component palette; click once to place |
| Annotate | Pen | Markup on a diagram. Ink stays ink |

Arch hint: “Click a component, then click once to place it.”

### Tools

Hand (H), Select (V or 1), Pencil (P or 7), Text (8), Eraser (E or 0), Shapes flyout, Arrow (A or 5), Image (I), Laser pointer (K).

**Shapes flyout:** Rectangle, Circle, Diamond, Triangle, Cylinder, Note (sticky), Frame (titled region — items inside move with it), Stamp.

**Pencil:** one pen. Widths Thin / Fine / Regular / Medium / Bold / Extra bold (2–18px), each shown as a real stroke in the panel. Width follows pressure (with a floor so a light touch still marks), speed, and tilt. Nothing smooths the path, and ink is not turned into shapes. Draw freely — ink is not turned into shapes. A selected stroke can still change line style. Older highlighter strokes still render.

**Arrows / connectors:** The arrow tool stays armed after each connector, and it keeps the last weight, color, dash, and heads. Other tools still return to Select; double-tap a tool (or long-press it on the radial toolbar) to lock it. Esc clears the lock. Select clears it too.

A component shows four ports: on hover with a fine pointer, and on selection with a coarse pointer. The dot is 9px (11px on a coarse pointer). The hit target is 34px (44px on a coarse pointer). Below 60% zoom the four ports hide and one Connect handle remains. Drag a port onto another component to bind it. The dragged side is pinned; a drop on the body leaves the other side automatic (`null`), so it flips when the boxes are rearranged. A drop on empty canvas opens a quick-add palette, Recent first, and picking a component places it and connects it in one undo step. Orthogonal routing leaves each side by 22px and rounds corners at 9px. Paths follow the shapes while they are dragged. Endpoints store component ids and a side, not cached coordinates. Deleting a component deletes its connectors, and one undo restores both.

Select two components and press Enter, or use Connect in the selection bar. A pencil stroke that starts inside one component and ends inside another, and leaves the first in between, becomes a connector. A stroke that ends on empty canvas stays ink. With one component selected, the radial toolbar offers Connect; the next tap on a second component completes it. Double-tap a connector to edit its label.

**Eraser:** Object (whole marks) or Part (split a stroke).

**Edit:** Group / ungroup (⌘G / ⌘⇧G), align, lock, opacity, solid and hatch fills, right-click context menu, system clipboard.

**Documents:** multiple drawings in IndexedDB, with thumbnails, rename, duplicate, and delete. JSON save/open remains the portability path.

**Images:** file picker, drag-drop, paste.

**Search:** “Find label or note” across shape and connector labels.

### Sketch stamps (5)

Database, Queue, Person, Cloud, Hex.

### Architecture stamps (60)

Grouped in the side panel:

| Group | Components |
| --- | --- |
| **Compute** | Client, Laptop, Phone, CDN, API Gateway, Load Balancer, Server, Workers, Function, Queue, Kafka, Storage, Event Bus, Users, Orders, Inventory, Auth, Monitor, FCM |
| **Cloud** | Cloud, AWS, S3, Azure, GCP, Cloudflare, Oracle Cloud, DigitalOcean, Alibaba |
| **Cache** | Cache, Redis, Memcached, ElastiCache, Hazelcast, KeyDB |
| **Database** | Database, Postgres, MySQL, MongoDB, DynamoDB, Cassandra, SQLite, SQL Server, Oracle DB, Snowflake, BigQuery, Cosmos DB, Elasticsearch, Neo4j |
| **Payments** | Payments, Stripe, PayPal, Razorpay, Square, Apple Pay, Google Pay, Adyen, Visa, Mastercard, Amazon Pay, UPI |

Provider logos (AWS, Stripe, Postgres, etc.) are drawn in-canvas, not loaded as image files.

### Laser pointer

Red trail, fades in about a second, **nothing is saved**. Copy: “Hold and drag — the red trail fades, nothing is saved.”

### Export and print

Dialog title: **Export & print**.

**Page tab** — theme, white, or transparent background. Print and PDF use a white page. Footer is always included.

- Source: Entire drawing, Current view, Selection
- Paper: A4, Letter, Legal, A3, A5
- Orientation, margins (8 / 12 / 18 / 25 mm + custom), scale (Fit page / Fit width / 100% / Custom), 9-point align, grid on/off
- Actions: Print, PNG, JPEG, PDF, SVG
- Large drawings at 100% tile across PDF pages
- Footer always: Made with love by Techlapse

**Video tab** — this is the **replay system**. Full spec is in [Core: live animated diagrams + replay](#core-live-animated-diagrams--replay). Do not treat it as a minor export option.

### Persistence (drawings stay on your device)

Sign in with Google to open the canvas. Your drawings never leave your device — the account exists only to carry your subscription across devices.

- Autosave to IndexedDB, keyed per document, with a thumbnail library
- Save / Open JSON canvas files (`{name}-{YYYY-MM-DD}.json`)
- Dirty indicator: “Save •”
- Storage-full chip when IndexedDB quota is exceeded
- No cloud sync, no share links, no multiplayer
- The account stores name, email, and subscription status. Drawings are never uploaded.

### Camera

Infinite pan and zoom (about 0.05×–24×). Space to pan. Pinch zoom. Zoom chip, zoom to fit, zoom to selection. Grid at 48 world units; hides when zoomed far out. Optional minimap.

### Paper

Night (default), Cream, and Paper. Choose it in More → Settings, stored as `ic-theme` (a previously saved `ic-paper` value is still read). The same dialog turns the grid and tilt shading on or off. Tilt shading defaults on.

### Not in the product

Do not mention or imply any of these as shipping features:

- Real-time collaboration or multiplayer
- Teams, cloud sync, or share links
- Template library
- Comments or version history beyond undo / redo

### Pricing and Pro (Google account)

Free is a complete tool. Pro sells professional video output. **Sign in with Google** is required to open the canvas. The account carries your subscription across devices; it does not store your drawings.

| | Free | Pro — ₹299/month inclusive of GST |
| --- | --- | --- |
| Canvas, component library, live diagrams | Yes | Yes |
| PNG / JPEG / PDF / print, local save | Yes | Yes |
| Video replay | 720p, 4s, watermarked | 1080p and 1080×1080, up to 8s, no watermark |

Annual billing is the marketing default (₹2,999/year inclusive of GST). Monthly stays available. Domestic INR via Razorpay payment link (`VITE_RAZORPAY_PAYMENT_LINK`). Card details are never stored by drawLapse.

If payment stops, local JSON files still open. Video export returns to Free limits.

---

## Tech stack (for accuracy, not for the landing hero)

React 18, TypeScript, Vite 8, Zustand (UI only). Custom mutable scene + `requestAnimationFrame` renderer. Three canvas layers: **paper** (committed), **live** (animations), **wet** (in-progress ink).

Libraries that shape the feel: **perfect-freehand** (annotate pen), **@excalidraw/laser-pointer** (ephemeral laser), **mp4-muxer** (client-side video). Persistence via IndexedDB and the File System Access API (download fallback).

Do **not** say the product is Excalidraw, based on Excalidraw, or a tldraw fork. The laser library is the only Excalidraw-related dependency.

---

## Brand system

### Default look: Night

Warm charcoal paper, not cold gray. Cream ink. Purple accent.

| Token | Hex | Use |
| --- | --- | --- |
| Paper | `#1a1916` | Canvas / page background |
| UI | `#242320` | Panels, toolbar |
| Ink | `#f0ece4` | Primary stroke and text |
| Muted | `#a39e93` | Secondary text |
| Border | `#3d3b36` | Hairlines |
| Hover | `#2e2c28` | Hover fills |
| Pressed | `#3a3833` | Pressed fills / grid |
| Accent | `#6965db` | Focus, selection, CTAs, frame wash |
| Heart / laser / error | `#c0392b` | Techlapse heart, laser, destructive |

On Night, the ink swatch labeled Black is remapped to cream `#f0ece4` so strokes stay visible.

### Ink palette (drawing colors)

| Label | Hex |
| --- | --- |
| Black (displays as White / cream on Night) | `#000000` → `#f0ece4` |
| Red | `#c0392b` |
| Blue | `#1d4ed8` |
| Green | `#2f7d32` |
| Orange | `#e67700` |
| Purple | `#7048e8` |

Sticky note fill: `rgba(245, 214, 120, 0.94)`. Frame wash: `rgba(105, 101, 219, 0.06)`.

### Themes

Night is the canvas default. Paper is the neutral light theme (`#ffffff` / `#1e1e1e`) and the export default. A stored cream theme reads as Paper.

### Aesthetic

- **Nodes:** 150×56, radius 7, a 4px accent bar for kind. External systems are the dashed border.
- **Strokes:** 1px node, 1.6px wire, 2.4px bulk data. Solid, dashed, and heavy are the three connector meanings.
- **Chrome:** Floating bottom toolbar, right options panel, 12px rounded panels, 8px buttons, circular color swatches. No in-app wordmark today.
- **Type in-app:** IBM Plex Sans 12.5/500 for labels. IBM Plex Mono 10.5 for runtime facts only.
- **Landing type:** Tight grotesque for UI/body. Optional warm serif or light handwritten accent for headlines only — keep it restrained.
- **Cursor:** Crosshair on the canvas.

### Hero visual

Dark Night canvas, or Paper when the diagram is for a doc. Purple accent. **Motion is the subject:** live-flow particles mid-path on every connector. Sample scene: Client → API Gateway → Server → Postgres, plus Redis and Stripe. The hero is that diagram from the canvas renderer. Not a static poster.

### Locked mark: infinity + live particle

**Do not invent a new logo.** The brand mark is locked:

- Cream infinity / lemniscate (`#f0ece4`) on Night paper (`#1a1916`)
- One accent `#6965db` **live particle** on the upper-right loop — the playhead of the replay
- App icon: rounded-rect / squircle, thicker stroke, particle included
- Favicon at 16px: infinity only (no particle — it disappears at that size)
- Favicon 32px+ and SVG: infinity + particle
- Maskable / Apple: same mark, extra padding, full-bleed Night field (OS applies the mask)

**Shipped files** (in `public/`):

| File | Use |
| --- | --- |
| `favicon.svg` | Primary tab icon |
| `favicon-16.png` / `favicon-32.png` / `favicon-64.png` | PNG fallbacks |
| `apple-touch-icon.png` | 180×180 iOS |
| `icon-192.png` / `icon-512.png` | PWA “any” |
| `icon-512-maskable.png` | PWA maskable |
| `icon-1024.png` | App / OG fallback |
| `site.webmanifest` | Install metadata |

**Avoid:** generic whiteboard clipart, checkmarks, clouds as the whole logo, Excalidraw-lookalike logos, photorealistic pens, tiny unreadable architecture diagrams in the favicon, or a second mark family.

### Wordmark

“drawLapse” in a tight grotesque, mixed case as written. Optional small “by Techlapse” credit. Do not stylize as DrawLapse, Draw lapse, or Infinite Canvas in marketing lockups.

---

## Competitive frame

**Same family as** Lucidchart, draw.io, Miro, Eraser: architecture diagrams.

**The gap we own:** a static architecture diagram is a commodity. drawLapse **plays the request path** and **replays it as a video walkthrough**. Flow particles on connectors, on the canvas and in the file.

**Also distinct:**

- A component library, ports, and zones
- Night on the canvas, Paper on export
- Drawings stay on your device — replay encodes in the browser

Do not pitch “another diagramming tool.” Pitch **architecture diagrams that explain themselves.**

**Honest gaps (do not hide, do not apologize at length):** no multiplayer, no cloud, early version.

---

## Constraints Claude must respect

- Do not invent collaboration, teams, cloud sync, or share links.
- Google sign-in is required to open the canvas. Do not claim “no account”, “no sign-up”, or “works offline”.
- Do not claim the product is Excalidraw or based on it.
- Footer / maker credit is **Techlapse**.
- Version is pre-release — no fake social proof unless labeled placeholder.
- Favicon path the app already expects: `/favicon.svg`.
- Do not add features to marketing that are not in [Features](#features-shipped--do-not-invent-more).
- **Always lead with live diagrams + video replay.** Do not lead with “infinite whiteboard” or a tool grid.
- Do not invent stroke-by-stroke drawing replay, a timeline editor, or hosted video. Replay = looping export of the live layer.
- Keep the Night palette. Do not rebrand as a light-first product.
- UI strings that already exist should be reused when they appear on a landing page or in screenshots (see below).

### Key product strings

```
drawLapse
Sketch | Arch | Architecture
Play live diagram | Pause live diagram
Export & print
Export video
Find label or note
Laser pointer · K
Made with love by Techlapse
Download a short loop of the live diagram. Arrows, stamps, and architecture logos stay in motion.
Add arrows or components to see motion in the video.
Click a component, then click once to place it.
Hold and drag — the red trail fades, nothing is saved
Draw freely — ink is not turned into shapes
```

Suggested CTAs: **Open the canvas** / **Export a replay** / **Try in the browser**. Avoid “Sign up free” or “Start collaborating”.

---

## Ready-to-copy Claude prompts

Use these as follow-ups after pasting this file. Each prompt assumes this document is the only source of truth.

### 1. Landing page

```
Using PROJECT.md as the only source of truth, design a single-page marketing site for drawLapse.

Requirements:
- Night theme: background #1a1916, ink #f0ece4, muted #a39e93, accent #6965db
- Lead with the core feature: live animated diagrams + video replay. Do not lead with generic whiteboard tools.
- Hero: product name, preferred tagline “Sketch freely. Diagram systems. Watch them move. Replay them as video.”, one-sentence pitch from this brief, CTA “Open the canvas” plus secondary “Export a replay”
- Hero visual: a Night-canvas architecture scene (Client → API Gateway → Server → Postgres, plus Redis and Stripe) with cream strokes and visible live-flow particles on every arrow. Suggest motion (dots mid-path, soft stamp glow). Not a white whiteboard screenshot mock. Optional small “replay” frame or play-loop cue.
- Feature sections, in this order: Live diagrams (play on canvas), Replay (video export loop), Arch stamps, Sketch, Page export, Local-first
- Do not invent collaboration or extra accounts beyond Google sign-in
- Footer: Made with love by Techlapse, heart #c0392b
- Voice: capable, calm, specific. No “trusted by thousands”
- Deliver: page structure, section copy, layout notes, and a component-level spec I can implement in React. Also give a complete HTML/CSS prompt I could hand to a generator.
```

### 2. Product icon (app)

```
The drawLapse app icon is already shipped in public/ (icon-1024.png, icon-512.png).
Using PROJECT.md as the only source of truth, do not invent a new mark.
If asked to refine: cream infinity + #6965db live particle on Night #1a1916, squircle, no text.
```

### 3. Favicon set

```
Favicons are already shipped: public/favicon.svg, favicon-16.png, favicon-32.png, favicon-64.png.
Using PROJECT.md as the only source of truth, do not invent a new mark.
16px is infinity only; 32px+ and SVG include the live particle.
```

### 4. OG / social image

```
Using PROJECT.md as the only source of truth, design an Open Graph image for drawLapse.

Requirements:
- 1200×630
- Night background #1a1916
- Product name “drawLapse”, tagline “Sketch freely. Diagram systems. Watch them move. Replay them as video.”
- Mini canvas scene: cream strokes, purple accent, live-flow dots on every connector, hint of a looping replay (play mark or film-strip is optional and must stay simple)
- Small Techlapse credit
- Safe margins so the title is not cropped by social platforms
- Deliver: a detailed art direction spec plus SVG or HTML/CSS that renders the image
```

### 5. PWA / maskable icons

```
Using PROJECT.md as the only source of truth, adapt the drawLapse app icon for PWA and maskable use.

Requirements:
- 192 and 512 PNG-ready SVG masters
- Maskable: keep the mark inside the 80% safe zone (no strokes near the edge)
- Same Night / cream / optional accent-dot system
- Note any changes vs the marketing app icon
- Deliver: SVG for 192, 512, and a maskable 512
```

### 6. Wordmark

```
Using PROJECT.md as the only source of truth, design the drawLapse wordmark.

Requirements:
- “drawLapse” mixed case, tight grotesque
- Primary lockup on Night #1a1916 in cream #f0ece4
- Reverse lockup (dark type on cream) for light export pages
- Optional small “by Techlapse” credit
- Do not use DrawLapse, Draw lapse, or Infinite Canvas as the marketing spelling
- Deliver: SVG lockups (horizontal + stacked) and type/spacing notes
```

### 7. Color and usage sheet

```
Using PROJECT.md as the only source of truth, produce a one-page brand usage sheet for the drawLapse landing page and icons.

Cover:
- Night palette with hex values and roles (background, surface, text, muted, border, accent, destructive)
- Ink colors for diagram illustrations
- Button styles (primary accent, ghost ink-on-night)
- How to draw a hero diagram (cream strokes, one accent, live-flow dots on arrows — motion is the brand)
- How to show replay (looping MP4 / play cue), not a static PNG-only story
- What not to do (cold gray dark mode, light-first hero, Excalidraw clone look, fake social proof)
- Deliver: a compact markdown usage sheet I can keep next to the site
```

---

## Quick reference for generators

```
Name: drawLapse
Studio: Techlapse
Core: Live animated diagrams + video replay
Tagline: Sketch freely. Diagram systems. Watch them move. Replay them as video.
Paper: #1a1916
Ink: #f0ece4
Muted: #a39e93
Accent: #6965db
Heart: #c0392b
CTA: Open the canvas / Export a replay
Favicon path: /favicon.svg
Google sign-in to open the canvas. Drawings stay on your device. No multiplayer.
Not Excalidraw. Not stroke-history replay — looping live-diagram video.
```
