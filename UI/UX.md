# drawLapse — UI/UX brief for Claude

Paste this file into Claude when the task is **improving the interface**, not inventing product features. Product truth (what the app *is*) lives in [`PROJECT.md`](PROJECT.md). This file is how it *looks, feels, and is used* today — and how to change that without breaking the brand.

**Do not invent collaboration, accounts, a public theme picker, stroke-history replay, or hosted video.** If a proposed control needs a feature that is not in PROJECT.md, stop.

---

## How to use this file

1. Keep [`PROJECT.md`](PROJECT.md) in context. This document does not override it.
2. Ask for one surface at a time: canvas chrome, Export dialog, landing, Learn, or a single flow (first-run, play, replay).
3. Prefer **refactoring existing chrome** over adding new panels, tours, or mascots.
4. Ship Night-first. Cream/Paper palettes exist in engine code only — do not expose a theme switcher.
5. After visual or layout work, verify **desktop + coarse pointer (tablet)** and `prefers-reduced-motion`.

### Files Claude should open first

| Surface | Primary files |
| --- | --- |
| Canvas shell | `src/App.tsx`, `src/App.module.css` |
| Tokens | `src/index.css` (`:root` / `html[data-paper="night"]`) |
| Bottom dock + side panel | `src/ui/Toolbar.tsx`, `src/ui/Toolbar.module.css` |
| Selection floating bar | `src/ui/SelectionBar.tsx`, `src/ui/SelectionBar.module.css` |
| Export & print | `src/ui/ExportDialog.tsx`, `src/ui/ExportDialog.module.css` |
| Boot | `src/ui/BootSplash.tsx`, `src/ui/BootSplash.module.css` |
| Cursors / layers | `src/App.module.css` (`.viewport[data-tool]`, `.layer`) |
| Tool copy | `src/shortcuts.ts` (`getToolHint`, `helpSections`, `toolTitle`) |
| UI state | `src/ui/store.ts` |
| Text overlay | `src/index.css` (`.canvasTextEdit`) |
| Landing | `src/landing/landing.css`, `src/landing/chrome.tsx`, `src/landing/sections/*` |
| Learn | `src/learn/index.tsx`, `src/learn/lesson.tsx`, `src/landing/landing.css` |

---

## Product surfaces (routes)

| Route | Job | Feel |
| --- | --- | --- |
| `/` | Marketing. Sell **live diagrams + looping replay**. | Scrolling document. Night paper, serif display, pill CTAs, 20px cards. |
| `/canvas` | The tool. Draw, play, export. | Full-viewport app. Floating chrome. Canvas is the hero; UI is secondary. |
| `/learn` and `/learn/:slug` | Short lessons with in-page demos. | Same marketing chrome as `/`. Lessons, not a second product. |

Do not merge landing density into the canvas, or canvas toolbars onto the landing page.

---

## Design principles (when improving)

1. **The board is the product.** Chrome floats. It never becomes a desktop-app ribbon. Keep the Night paper visible on all four edges.
2. **Play and replay must be findable.** Live motion is the core feature. Play/pause and Export video should not feel equal to “more overflow.” Improving hierarchy here is in scope; adding a mascot or onboarding carousel is not.
3. **Quiet, not empty.** Hairline borders, `--ui` fills, no drop shadows except where a bar must lift off the board (selection bar, export modal).
4. **One accent.** `#6965db` is focus, selection, primary landing CTA, frame wash, live particle. Do not introduce a second brand color. Heart/laser/error stays `#c0392b`.
5. **Reuse strings.** If `src/shortcuts.ts` or PROJECT.md already has the sentence, use it. Do not rewrite “Play live diagram” to “Animate” or “Start.”
6. **Hand-drawn on the board, crisp in the chrome.** Rough.js wobble is for shapes on paper. Toolbar icons are clean 24×24 strokes, ~1.7px, round caps.
7. **Arch vs Sketch is a mode, not a skin.** Switching mode changes the side panel content, not the whole palette.
8. **Local-first honesty.** No avatar, no “share,” no cloud glyph. File actions are Save / Open JSON. Dirty state is `Save •`.
9. **Motion is for the diagram, not the chrome.** Live particles belong on arrows and stamps. UI may fade/slide 150–200ms. The floating radial bloom is the one chrome exception: a compositor `linear()` spring (k=420, c=26, ζ≈0.63, ~7.6% overshoot, ~310ms to 2%). No bounce on docks, no glow pulse on buttons. Honor `prefers-reduced-motion` with 120ms fades and no overshoot.
10. **Fit a 13-inch laptop and an iPad.** If the dock wraps or collides with the selection bar, that is a bug, not a “mobile version.”

---

## Tokens (in-app)

Defined in `src/index.css`. Landing duplicates the same hex in `src/landing/landing.css`.

| Token | Hex | Role |
| --- | --- | --- |
| `--paper` | `#1a1916` | Canvas and page background. Warm charcoal, not cool gray. |
| `--ui` | `#242320` | Panels, dock, dialogs, menus. |
| `--ink` | `#f0ece4` | Primary type and icons. |
| `--muted` | `#a39e93` | Hints, labels, secondary. |
| `--border` | `#3d3b36` | 1px hairlines. |
| `--hover` | `#2e2c28` | Hover fill. |
| `--pressed` | `#3a3833` | Selected / pressed fill; also grid. |
| `--accent` | `#6965db` | Focus ring, selection, landing primary button. |
| Heart / laser / error | `#c0392b` | Destructive, laser, Techlapse heart. |

**Do not** restyle Night to `#111` / `#000` / zinc. Do not add glassmorphism on the canvas dock (landing nav blur is already a marketing exception).

### Type

| Context | Stack | Notes |
| --- | --- | --- |
| In-app chrome | `ui-sans-serif, system-ui, sans-serif` | 9–13px. Uppercase micro-labels: 10–11px, `letter-spacing: 0.04em–0.06em`, `font-weight: 600`. |
| In-canvas text | Same grotesque, weight 600 | Overlay: `.canvasTextEdit`. |
| Landing body | `--font` (system grotesque) | 16px / 1.5. |
| Landing headlines | `--display` (Iowan / Palatino / Georgia) | Tracking slightly tight (`-0.02em`). |

Never put the display serif on toolbar buttons.

### Radius and size (in-app today)

| Element | Size |
| --- | --- |
| Dock / side panel / menus / flyouts | 12px radius, 1px `--border` |
| Export dialog | 14px radius |
| Icon buttons | 36×36, inner radius 8px |
| Selection bar buttons | 28×28, radius 6–8px |
| Color swatches | Circle, 18–24px, 2px border |
| Inputs | height 28px, radius 7px |
| Hint pill | `border-radius: 999px` |
| Landing cards / stage | 20px; landing buttons 44–48px pills |

When unifying, **move the canvas slightly toward landing radii (12–16px)**, not the landing toward 8px cubes. Do not make in-app buttons pills unless they are marketing CTAs.

### Elevation

- Dock and side panel: **no shadow** — border only.
- Selection bar: `0 8px 28px rgba(0,0,0,0.34)` so it reads against ink.
- Export modal: dim overlay `rgba(42, 38, 32, 0.38)` + `0 18px 48px rgba(42, 38, 32, 0.22)`.
- Color popovers: light shadow OK.

### Focus

Existing text overlay: `1px solid var(--accent)` + `0 0 0 3px rgba(105, 101, 219, 0.22)`. Keep keyboard focus visible on every dock control. Do not remove `aria-pressed` / `aria-expanded` in restyles.

---

## Canvas chrome map (as shipped)

Full viewport. Three stacked canvases: **paper** (committed), **live** (motion), **wet** (in-progress ink). Pointer events on the viewport; canvases are `pointer-events: none`.

```
┌─────────────────────────────────────────────────────────────┐
│  Night paper                                                │
│                                      ┌──────────────────┐   │
│                                      │ Side panel       │   │
│                                      │ 216px / 252 Arch │   │
│                                      │ top-right        │   │
│                                      └──────────────────┘   │
│                                                             │
│              [ selection bar — follows selection ]          │
│                                                             │
│     ┌ hint pill / search / help ──────────────────────┐     │
│     │ optional optBar (arrow route / dash / heads)    │     │
│     │ bottom dock: undo · redo · PLAY · tools · more  │     │
│     └─────────────────────────────────────────────────┘     │
└─────────────────────────────────────────────────────────────┘
```

Safe-area insets: side panel `16px + env(safe-area-inset-*)`; dock `10px + env(safe-area-inset-bottom)`.

### Bottom dock (`Toolbar` `.dock`)

Centered column, `z-index: 2`.

**Order (left → right on the bar):**

1. Undo, Redo
2. **Play / Pause live diagram** (`aria-pressed` when playing). Default **on**. Icon only (play triangle / pause bars). This is the core control — treat it as such in any redesign.
3. Divider
4. Lead tools: Hand, Select, Pencil, Text, Eraser
5. Shapes flyout (last-used shape icon; flyout opens **upward**)
6. Arrow, Image
7. Divider
8. Overflow **More** (⋯): Save (`Save •` if dirty), Open, Search, Export & print, Shortcuts, Laser pointer · K

**Above the bar, conditionally:**

- Tool **hint** pill (`.hint`) — one line, ellipsis. Copy from `getToolHint`.
- **Search** row when opened from More.
- **Shortcuts** panel (`.help`) when `?` or More → Shortcuts.
- **Arrow options** strip (`.optBar`) when the arrow tool is active: route Straight / Curve / Z, solid/dashed, heads.

Keyboard badges on tool buttons hide below **1366px** (`.key { display: none }`).

### Right side panel (`Toolbar` `.side`)

Always visible. Width 216px; **252px in Arch**. Scrolls. Content switches with tool + `drawMode`:

| Context | Contents |
| --- | --- |
| Always | Mode: **Sketch** / **Arch** segmented control |
| Arch | “Click a component, then click once to place it.” + grouped stamp tiles (36×36 glyph, 10px caption, 2 columns) |
| Sketch + stamp tool | 5 sketch stamps |
| Pencil | Ink swatches, six size rows (a real stroke sample at that width). 34px rows, 44px on a coarse pointer. Theme, grid, and tilt shading are in More → Settings |
| Arrow | Color, stroke, fill-adjacent options live on `.optBar` |
| Laser | “Hold and drag — the red trail fades, nothing is saved” |
| Text | “Click the canvas to type” |
| Image | Place / drop / paste hint |

Selected tool uses `aria-pressed="true"` + `--pressed` fill + `--border`.

### Selection bar

Floats near the selection (`z-index: 6`). Flips above the box if the default position would sit in the bottom 88px (dock collision). Wraps; max width `min(96vw, 640px)`.

Shows only relevant groups: stroke color, width, dash/route/heads, tint fill, text color/size/BIU/align/list, bring forward / send back.

Do not turn this into a permanent top inspector. It is Excalidraw-like: **appears on selection, dies on clear**.

### Export & print dialog

Modal, `z-index: 20`. Tabs: **Page** | **Video**. Title **Export & print**. Video tab *is* the replay system — lead with its copy, do not hide it behind Page.

- Page: still frames. “Images keep the current canvas theme. Print and PDF use a white page. Footer is always included.”
- Video: “Download a short loop of the live diagram…” Preview line `{seconds}s · 30fps · live motion · {width} × {height}`. Empty-motion hint: **“Add arrows or components to see motion in the video.”**
- Primary action: ink-filled button (`.primary`). Ghost actions: paper fill + border.
- Escape / overlay click should close when not busy (preserve cancel-during-encode).

**Known visual debt:** `ExportDialog.module.css` still contains **light-theme leftovers** (preview band `#e8e2d6`, chip hover `#f3eee5`, pressed chip border `#cfc7b8`, legend `#8a8276`). Night-washing this dialog is a high-value, in-scope UX fix. Do not introduce a second “document cream” chrome unless it is clearly a **print preview** of a white page, not the dialog chrome itself.

### Boot splash

Full-screen Night. Cream infinity draws on, then accent particle lands, then the wordmark. Reduced motion: skip draw, hold ~280ms vs ~2400ms.

The product name is **drawLapse**. Techlapse is the maker credit only.

### Cursors (`App.module.css`)

| Tool | Cursor |
| --- | --- |
| Default draw | `crosshair` |
| Select | `default` |
| Hand | `grab` |
| Eraser | `cell` |
| Image | `copy` |
| Text | `text` |
| Laser | tiny red-dot hotspot |

Preserve these when restyling. Do not use a custom branded cursor for Select/Pencil.

---

## Interaction model

### Tools and keys

Reuse `src/shortcuts.ts`. Labels in the UI must match `TOOL_SHORTCUTS` (Pencil not Pen in user-facing copy — the tool id is `"pen"` in code).

| Tool | Badge / hint |
| --- | --- |
| Hand | H |
| Select | V or 1 · L lasso · V V menu then 1–2 |
| Pencil | P or 7 |
| Text | T or 8 |
| Eraser | E or 0 |
| Arrow | A or 5 |
| Image | I |
| Laser | K |
| Shapes | S menu then 1–8 · R/2, O/4, D/3, Y, N, F, G · triangle S then 4 |

Global: Space pan, pinch / ⌘-scroll zoom (~0.05×–24×), ⌘Z / ⌘⇧Z undo redo, ⌘S save, ⌘O open, ⌘P export, ⌘F search, `?` shortcuts, Esc clear selection. Stylus: two-finger undo, three-finger redo.

### Live diagram

- Control label: **Play live diagram** / **Pause live diagram**.
- Default on; stored in `localStorage` `ic-live`.
- Pauses when the tab is hidden.
- Motion lives on the live layer — chrome should not dim or blur the board while playing.

### First run

Autosave restore, then a quiet starter scene may seed (`ic-starter-seeded`) with live already playing. Do not add a modal tutorial on top of that unless asked. The hint pill is the teaching surface.

### Feedback

There is **no toast system**. Status is: hint pill, dialog error/progress text, `Save •`, button `aria-pressed`. If you need a confirmation, prefer inline on the control that caused it. A toast stack is allowed only if it is tiny, bottom-center, auto-dismiss, and does not cover the dock.

---

## Landing and Learn (marketing)

Tokens match Night. Differences that **should stay**:

- Wider wrap `min(1120px, calc(100% - 48px))` (32px on small screens)
- Section padding ~88px
- Sticky nav, 68px, blur, muted links, pill **Open the canvas**
- Display serif headlines, grotesque body
- Stage: 20px radius, 16:9, accent radial glow behind **HeroCanvas** only (not the whole page)
- Scroll reveal: `[data-reveal]` fade + 16px translateY once; skip if reduced motion
- Cards: `--ui` fill, 20px radius, hover `translateY(-2px)` + brighter border
- FAQ: large rows, `+`/`−`, `grid-template-rows` height, no bounce
- CTAs: **Open the canvas** / **Export a replay** / **Get Pro**. Never “Sign up.”

When improving landing UX: hierarchy, spacing, FAQ hit targets, nav on small screens, stage clipping. Do not replace HeroCanvas with a stock video. Do not add fake metrics.

Learn pages reuse `MarketingShell` + `landing.css`. Lesson demos should feel like a **cropped canvas**, not a second toolbar.

---

## Accessibility (required in every UI change)

- Icon-only buttons need `aria-label` (dock already does).
- Toggle tools: `aria-pressed`. Flyouts: `aria-expanded`. Dialogs: focus trap + Esc.
- Do not rely on color alone for Play vs Pause; keep distinct icons.
- Hit targets: 36px on the dock is the floor; coarse pointer media queries already bump export chips to 34px — extend that pattern if you add controls.
- `prefers-reduced-motion`: splash, landing reveal, hero glow pulse, live particles (engine already gates hero live). Do not add undamped animation to chrome.
- Contrast: cream on Night and muted on Night are the allowed pairs. Do not put `--muted` on `--paper` for primary actions.
- Laser and heart red is for **ephemeral / destructive**, not for primary CTAs.

---

## What is working (do not “fix” without cause)

- Floating dock + right inspector, not a top menu bar.
- Mode switch Sketch / Arch in the side panel.
- Arch tiles drawn by the engine (not PNG icons).
- Selection bar that only shows relevant style groups.
- Hint copy that teaches the current tool in one sentence.
- Night paper as the default brand, including marketing.
- Play control already in the primary dock (even if it is too quiet).
- Export split into Page vs Video.

---

## Known UX problems (prefer these over speculative redesigns)

Work these in order unless the user names a different target.

1. **Core feature is visually quiet.** Play/pause is a 36px icon between Redo and Hand. Export video is behind **More → Export & print → Video**. Make play and replay easier to discover without adding a second product.
2. **Export dialog is half light-themed.** Night-wash chrome; keep the **page preview** as a white/cream sheet because print/PDF really are white.
3. **Naming.** User-visible chrome is **drawLapse**. Techlapse only in footer/credit.
4. **Dock density on laptop width.** Keys already hide at 1366px; wrapping or clipping of the bar is likely below ~900px. Overflow tools, don’t shrink icons below 36px.
5. **Side panel vs board.** Always-on 216–252px panel covers the right of the infinite canvas. Collapsing it on small viewports (toggle, not a new feature) is in scope.
6. **Selection bar vs dock.** Flip logic exists; still easy to overlap the hint pill. Keep a reserved bottom band.
7. **Help panel eats the dock column.** Shortcuts as a centered modal (like Export) would scale better than a 52vh card stacked on the tools.
8. **File / search / export buried.** Save dirty, Export, and Search are high-frequency. A small cluster (not a ribbon) is in scope.
9. **Landing vs app chrome mismatch.** Fine that marketing is airier; not fine if in-app hover/pressed states feel like a different product (especially Export).
10. **No empty-canvas coaching besides the hint pill.** If you add anything, one sentence + Play, not a five-step wizard.

---

## Copy rules (UI)

Voice: capable, calm, instructional. Short imperatives.

**Use**

- Play live diagram / Pause live diagram
- Export & print / Export video
- Find label or note
- Click a component, then click once to place it.
- Draw freely — ink is not turned into shapes
- Hold and drag — the red trail fades, nothing is saved
- Save • (dirty)
- Open the canvas / Export a replay

**Do not use**

- Sign up, Log in, Share, Invite, Workspace, Cloud, Sync
- Animate, Magic, AI, Delightful
- Excalidraw, tldraw, Miro (except in PROJECT.md competitive frame, never in the UI)
- “Theme,” “Dark mode” as a user-facing setting

---

## Visual don’ts

- Cold gray / blue-black “default dark mode”
- Light-first in-app chrome
- Heavy shadows on the dock
- Colored fills on every selected tool (pressed gray + hairline is enough; accent is for focus and Play-if-you-highlight-it)
- Replacing Rough.js shapes with flat Material geometry
- Photorealistic tool icons or Fluent/Carbon icon packs that clash with the 1.7px stroke set
- A second logo; the mark is cream infinity + one accent particle
- Cookie banners, chatbot, testimonial carousels

---

## Implementation notes for Claude

- CSS modules next to the component. Tokens stay in `src/index.css` (app) and `src/landing/landing.css` (marketing). Do not hardcode `#1a1916` in new files if a token exists.
- Zustand (`src/ui/store.ts`) is UI-only. Scene stays in the engine. Don’t put hover state in the scene.
- Tool id `"pen"` is Pencil in the UI.
- Preserve `data-ic-viewport` and `data-tool` on the viewport — input and cursors depend on them.
- Selection bar is portaled in the UI tree above the canvas; keep `pointer-events` so the board still receives unused clicks.
- If you change Export, keep Free vs Pro limits as-is (720p/4s watermark vs 1080p/8s). Grey out or hint; don’t hide the Video tab.
- Verify in the browser: first-run splash → play particles → select a shape (bar) → Export Video tab → landing `/` still Night.

---

## Ready-to-copy Claude prompts

Paste PROJECT.md + this file, then one prompt.

### 1. Night-wash the Export dialog

```
Using PROJECT.md + UI/UX.md, restyle src/ui/ExportDialog.module.css (and markup only if required) so the dialog chrome is Night: --ui / --border / --ink / --muted / --hover / --pressed. Keep the page/video preview of a white print sheet as a preview of output, not as the dialog theme. Preserve tabs, copy, Free/Pro limits, and busy/cancel. Check coarse-pointer sizes.
```

### 2. Make Play + Replay discoverable

```
Using PROJECT.md + UI/UX.md, improve the canvas dock hierarchy so Play live diagram and Export (video) are easier to find. Do not add accounts, tours, or a second toolbar. Do not bury Play. Keep 36px minimum hit targets. Propose the smallest change that works at 1280×800 and on iPad.
```

### 3. Collapse the side panel on small viewports

```
Using PROJECT.md + UI/UX.md, make the right tool-options panel collapsible below a sensible breakpoint without removing Arch stamp browsing on desktop. Keep Sketch/Arch mode accessible. Do not add a hamburger that hides Play.
```

### 4. Unify product naming in chrome

```
Using PROJECT.md + UI/UX.md, keep user-visible naming as **drawLapse**. Leave Techlapse as the maker credit. Do not change engine, routes, or IndexedDB names unless required.
```

### 5. Shortcuts as a modal

```
Using PROJECT.md + UI/UX.md, present keyboard shortcuts in a Night modal consistent with Export & print, opened by ? and More → Shortcuts. Reuse helpSections() copy. Do not restyle kbd into pills.
```

### 6. Landing polish only

```
Using PROJECT.md + UI/UX.md, improve landing UX (nav on small screens, FAQ hit area, CTA contrast, reveal/reduced-motion) without changing claims, pricing, or replacing HeroCanvas.
```

### 7. Selection bar collision

```
Using PROJECT.md + UI/UX.md, keep the selection style bar from overlapping the bottom dock and hint pill at common zoom levels. Prefer reserved bottom inset over a permanent top inspector.
```

---

## Quick reference

```
Paper #1a1916   UI #242320   Ink #f0ece4   Muted #a39e93
Border #3d3b36  Hover #2e2c28  Pressed #3a3833  Accent #6965db
Heart/laser #c0392b

In-app: grotesque, 12px panels, 36px icon buttons, floating dock
Landing: same Night, serif headlines, 20px cards, pill CTAs

Lead with Play live diagram + Export video
Google sign-in to open the canvas. No share, no theme picker, no Excalidraw clone chrome
```
