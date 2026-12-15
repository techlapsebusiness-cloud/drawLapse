# Spec audit — 2026-12-15 — 50484af

PASS 57  FAIL 19  PARTIAL 11  MISSING 1  UNCLEAR 6  RUNTIME 15

Specs read: RESPONSIVE.md, UI/UX.md, PROJECT.md, audit-prompt.md (Phase 2 mechanical checks)
Build: pass   Typecheck: 0 errors   Tests: 141 pass / 0 fail (server/src/lib.test.js not run)

> **Scope note.** The audit prompt expects specs in `docs/specs/`, and that directory does not exist. The repo's own specs (`RESPONSIVE.md`, `UI/UX.md`, `PROJECT.md`) were audited instead. The prompt also mentions a `pro-rebuild-plan.md` and tokens such as `0.18px` sample threshold, `0.82` baseline quantile, and `r7`. No file in the repo defines the first two, so they are **not graded**. Add those specs and re-run to cover them.
>
> `severity` is `null` for PASS and RUNTIME rows. Spec ids: `res` = RESPONSIVE.md, `uiux` = UI/UX.md, `proj` = PROJECT.md, `mech` = Phase 2 mechanical checks.
>
> Several UNCLEAR rows exist because **the specs contradict each other**, not because one spec is vague. RESPONSIVE.md says "no always-on right panel", while UI/UX.md describes one as shipped. PROJECT.md requires a theme setting and an Account, which RESPONSIVE.md rejects. UI/UX.md says to keep Rough.js, which has been removed. Decide which document wins before the next correction pass.


## audit-prompt.md

| id | Check | Verdict | Severity | Evidence | Deviation |
|---|---|---|---|---|---|
| mech-06 | Must-hit: inert (not aria-hidden) on hidden chrome | FAIL | major | `src/ui/chrome/PanelHost.tsx:177` | Zero hits for `inert`. The closed overlay panel uses `aria-hidden` and `pointer-events: none`, but its buttons can still be reached with Tab |
| mech-01 | Zero-hit grep: roughjs / seed / streamline / stabilise / shape recognition / hachure | FAIL | minor | `src/engine/laser.ts:16`, `src/engine/pen.ts:56`, `src/engine/migrate.ts:56`, `src/engine/migrate.ts:59`, `vite.marketing-guard.ts:3` | 11 hits. Justified: pen.ts:56 `streamline: 0` disables it; migrate.ts:56-59 is the seed-stripping migration shim; vite.marketing-guard.ts:3 is a ban list; the rest are tests. Unjustified: laser.ts:16 `streamline: 0.4` smooths laser input |
| mech-08 | Suspicious literal: 88px chrome threshold | FAIL | minor | `src/ui/chrome/chrome.module.css:297`, `src/ui/Minimap.module.css:4`, `src/ui/StepsPanel.module.css:4`, `src/ui/chrome/useChrome.ts:226`, `src/ui/chrome/useChrome.ts:229`, `src/index.css:4` | 88px is still the fallback in 6 places. The overlay panel bottom (chrome.module.css:297) reads --bar-height with an 88px fallback, not --chrome-bottom |
| mech-15 | Every test file is run by npm test | FAIL | minor | `package.json`, `server/src/lib.test.js` | The test glob covers src/ui/{radial,arch,chrome} and src/engine only, so server/src/lib.test.js never runs |
| mech-11 | Suspicious: localStorage / sessionStorage | UNCLEAR | minor | `src/engine/live.ts:30`, `src/engine/theme.ts:156`, `src/ui/store.ts:68` | 44 call sites. PROJECT.md requires localStorage (`ic-live`, `ic-theme`), and the audit prompt flags it as unavailable |
| mech-02 | Must-hit: pointer: coarse | PASS |  | `src/ui/chrome/useChrome.ts:28`, `src/ui/chrome/chrome.module.css:724` |  |
| mech-03 | Must-hit: getCoalescedEvents | PASS |  | `src/engine/inkCapture.ts:56` |  |
| mech-04 | Must-hit: getPredictedEvents | PASS |  | `src/engine/ink.ts:63` |  |
| mech-05 | Must-hit: pointercancel | PASS |  | `src/engine/input.ts:2476`, `src/ui/chrome/PanelHost.tsx:126` |  |
| mech-07 | Must-hit: --chrome-bottom is computed, not a literal | PASS |  | `src/ui/chrome/useChrome.ts:205`, `src/ui/Toolbar.tsx:79` |  |
| mech-09 | Suspicious: HTML5 draggable | PASS |  | `src/ui/radial/ToolRing.tsx:90`, `src/ui/radial/Puck.tsx:29` |  |
| mech-10 | Suspicious: aria-hidden on bar/toolbar | PASS |  | `src/ui/chrome/BottomBar.tsx:85` |  |
| mech-12 | Typecheck: tsc --noEmit | PASS |  | `tsconfig.app.json` |  |
| mech-13 | npm run build | PASS |  | `package.json` |  |
| mech-14 | npm test | PASS |  | `package.json` |  |
| mech-16 | No @ts-ignore / @ts-expect-error / eslint-disable | PASS |  | `src/` |  |

## RESPONSIVE.md

| id | Check | Verdict | Severity | Evidence | Deviation |
|---|---|---|---|---|---|
| res-01 | Reject: hit target below 36px fine / 44px coarse | FAIL | major | `src/ui/chrome/chrome.module.css:427`, `src/ui/chrome/chrome.module.css:439`, `src/ui/chrome/chrome.module.css:494`, `src/ui/chrome/chrome.module.css:516`, `src/ui/chrome/chrome.module.css:654`, `src/ui/chrome/chrome.module.css:735`, `src/ui/chrome/chrome.module.css:740` | Swatch is 22px (28 on coarse), nib 28 (36 on coarse), Sketch/Arch .seg 28 and .modeBtn 32 (no coarse bump), Arch search 32. None of them pads its hit area |
| res-02 | Reject: Play in overflow, reordered, or hidden at any breakpoint | FAIL | major | `src/ui/radial/policy.ts:9`, `src/ui/radial/policy.ts:14`, `src/ui/Toolbar.tsx:161`, `src/ui/radial/ToolRing.tsx:72` | The radial is on by default for any coarse pointer or width < 1100, and it removes the dock. Play exists only inside the ring, which returns null while closed, so Play is not on screen until the puck is opened |
| res-11 | Reject: bounce, spring, elastic sheet snapping, motion outside 150-200ms ease-out | FAIL | major | `src/ui/chrome/PanelHost.tsx:11`, `src/ui/chrome/PanelHost.tsx:27`, `src/ui/chrome/chrome.module.css:309`, `src/ui/chrome/chrome.module.css:314` | The sheet snaps with `520ms cubic-bezier(0.22, 1.42, 0.28, 1)` (overshoot) and rubber-bands at RUBBER 0.28. The overlay panel slides at 420/520ms |
| res-23 | Sheet used at every class; no always-on right panel | FAIL | major | `src/ui/chrome/useChrome.ts:34`, `src/ui/chrome/PanelHost.tsx:142` | The sheet is used only below 600px. 600-1099 gets a slide-in overlay; at 1100 and above an always-on rail (216px, 280 at XL) |
| res-25 | Build 10: two-tier primary bar, 5 slots [Undo][Play][active tool][Tools][More] | FAIL | major | `src/ui/chrome/BottomBar.tsx:298`, `src/ui/chrome/BottomBar.tsx:332`, `src/ui/chrome/BottomBar.tsx:356`, `src/ui/chrome/BottomBar.tsx:381` | Compact renders 8 controls: Undo, Play, Pencil, Eraser, ToolChip, InkChip, Zoom, More. Slot 3 is a fixed Pencil, not the active tool. There is no 8-slot Medium variant |
| res-35 | Class breakpoints 600 / 1024 / 1440 / 1920 | FAIL | major | `src/ui/chrome/useChrome.ts:35`, `src/ui/chrome/useChrome.ts:36`, `src/ui/chrome/useChrome.ts:41`, `src/ui/radial/policy.ts:10` | Breakpoints are 600 and 1100. The 1024 Expanded boundary does not exist, and there is no Medium tier |
| res-19 | Build 6: 44px on coarse across all chrome via any-pointer | PARTIAL | major | `src/ui/chrome/useChrome.ts:28`, `src/ui/chrome/chrome.module.css:713`, `src/ui/chrome/chrome.module.css:724`, `src/ui/SelectionBar.module.css:207`, `src/ui/ExportDialog.module.css:401`, `src/ui/ports/PortsOverlay.tsx:53`, `src/engine/placeSize.ts:20` | JS --chrome-target uses `any-pointer: coarse`. Every CSS bump and the ports overlay use primary `pointer: coarse`, so iPad with a trackpad gets fine-pointer sizes |
| res-10 | Reject: second accent colour, or accent fill on pressed tools | FAIL | minor | `src/engine/theme.ts:13`, `src/engine/render.ts:361` | GUIDE_COLOR `#e23d8c` (pink) draws snap guides on the board. Pressed tools correctly use --pressed |
| res-34 | Build 18: one motion vocabulary, one duration, one easing | FAIL | minor | `src/ui/chrome/chrome.module.css:25`, `src/ui/chrome/chrome.module.css:309`, `src/ui/chrome/PanelHost.tsx:11` | Durations mix 120/140/150/160/180/200/420/520ms. Easing mixes `ease`, ease-out, a material curve, and an overshoot curve |
| res-24 | Sheet dismissible by drag-down to hidden | MISSING | minor | `src/ui/chrome/PanelHost.tsx:23`, `src/ui/chrome/PanelHost.tsx:85` | There is no hidden snap. Drag clamps at PEEK_H (rubber below it) |
| res-18 | Build 5: Shortcuts becomes a modal | PARTIAL | minor | `src/ui/ShortcutsModal.tsx:10`, `src/engine/input.ts:2053` | Modal and Esc work. It has no focus trap and no initial focus |
| res-22 | Build 9: sheet snaps Peek 88 / Half 45vh / Full 88vh | PARTIAL | minor | `src/ui/chrome/PanelHost.tsx:8`, `src/ui/chrome/PanelHost.tsx:19`, `src/ui/chrome/PanelHost.tsx:20` | Half and Full match. Peek is 96px, not 88 |
| res-27 | Build 12: arrow optBar moved into panel/sheet | PARTIAL | minor | `src/ui/chrome/panelContext.ts:7`, `src/ui/radial/tool-options.ts:51` | optBar is gone. With the arrow tool active, the panel shows the Arch library: route and heads live only in the radial option arc and on a selected connector |
| res-29 | Large+: inline Export opens Page; a caret offers Video | PARTIAL | minor | `src/ui/chrome/BottomBar.tsx:364`, `src/ui/chrome/BottomBar.tsx:367` | Video is a separate full-width text button, not a caret |
| res-30 | Build 14: 3-column Arch in the Full sheet at XL | PARTIAL | minor | `src/ui/chrome/ArchLibrary.tsx:200`, `src/ui/chrome/useChrome.ts:72` | 3 columns are keyed to width >= 1920, not to the Full snap. XL shows them in a 280px rail, not a sheet |
| res-37 | Sheet a11y: dialog role, aria-modal by snap, focus containment at Full, Esc collapses, handle keys | PARTIAL | minor | `src/ui/chrome/PanelHost.tsx:274`, `src/ui/chrome/PanelHost.tsx:275`, `src/ui/chrome/PanelHost.tsx:93`, `src/ui/chrome/PanelHost.tsx:193` | Everything except focus containment at Full, which is missing |
| res-39 | Reduced motion: sheet instant, no chrome translate, --chrome-bottom transition off | PARTIAL | minor | `src/ui/chrome/PanelHost.tsx:272`, `src/index.css:60`, `src/ui/chrome/chrome.module.css:698` | The sheet and --chrome-bottom transitions are disabled. The bar's and overlay's transform transitions still run at 120ms |
| res-40 | env(safe-area-inset-*) on sheet, primary bar, side panel, every modal | PARTIAL | minor | `src/ui/chrome/chrome.module.css:37`, `src/ui/ExportDialog.module.css:8`, `src/ui/chrome/chrome.module.css:356`, `src/ui/chrome/chrome.module.css:283`, `src/ui/chrome/chrome.module.css:41` | Bleed bar and Export modal: yes. Sheet, rail, overlay, and floating bar: no inset |
| res-09 | Reject: theme picker, accounts UI, share glyph, cloud icon | UNCLEAR | minor | `src/ui/SettingsDialog.tsx:48`, `src/ui/menu/moreMenu.ts:102` | Settings has Theme chips and More has Account. PROJECT.md:231 and :244 require both |
| res-16 | Build 3: hint pill offset reads --chrome-bottom | UNCLEAR | minor | `src/ui/chrome/chrome.module.css:222` | The hint is positioned from --bar-height + --peek-height. --chrome-bottom includes the hint's own height, so reading it would be circular |
| res-20 | Build 7: hover-only affordances removed | RUNTIME |  | `src/ui/chrome/chrome.module.css:749` |  |
| res-33 | Build 17: optical alignment pass on dock icons | RUNTIME |  | `src/ui/icons.tsx` |  |
| res-41 | Verify 360x800 coarse | RUNTIME |  | `src/ui/chrome/BottomBar.tsx:298` |  |
| res-42 | Verify 390x844 coarse, notched | RUNTIME |  | `src/ui/chrome/chrome.module.css:37` |  |
| res-43 | Verify 844x390 coarse landscape | RUNTIME |  | `src/ui/chrome/PanelHost.tsx:84` |  |
| res-44 | Verify 768x1024 coarse | RUNTIME |  | `src/ui/chrome/useChrome.ts:36` |  |
| res-45 | Verify 1024x768 coarse (iPad landscape) | RUNTIME |  | `src/ui/radial/policy.ts:9` |  |
| res-46 | Verify 1024x768 fine | RUNTIME |  | `src/ui/radial/policy.ts:9` |  |
| res-47 | Verify 1280x800 fine | RUNTIME |  | `src/ui/SelectionBar.tsx:93` |  |
| res-48 | Verify 1440x900 fine | RUNTIME |  | `src/ui/chrome/useChrome.ts:70` |  |
| res-49 | Verify 2560x1440 fine | RUNTIME |  | `src/ui/chrome/useChrome.ts:72` |  |
| res-50 | Verify 1440x900 @200% | RUNTIME |  | `src/ui/chrome/useChrome.ts:108` |  |
| res-51 | Verify flow: splash -> Play -> select -> Export Video -> / Night | RUNTIME |  | `src/ui/BootSplash.tsx:29` |  |
| res-03 | Reject: branching Expanded on width alone | PASS |  | `src/ui/chrome/useChrome.ts:28`, `src/ui/chrome/useChrome.ts:69` |  |
| res-04 | Reject: second side-panel implementation for the sheet | PASS |  | `src/ui/chrome/PanelHost.tsx:140` |  |
| res-05 | Reject: permanent top inspector replacing the selection bar | PASS |  | `src/ui/SelectionBar.tsx:92`, `src/ui/Toolbar.tsx:141` |  |
| res-06 | Reject: hamburger, tours, mascots, carousels, toast stacks | PASS |  | `src/` |  |
| res-07 | Reject: growing icon or dock size on large screens | PASS |  | `src/ui/chrome/useChrome.ts:69`, `src/ui/chrome/chrome.module.css:96` |  |
| res-08 | Reject: glassmorphism on the canvas dock | PASS |  | `src/ui/chrome/chrome.module.css:54`, `src/landing/landing.css:68` |  |
| res-12 | Reject: a third product name | PASS |  | `index.html:33`, `src/ui/BootSplash.tsx:29`, `landing.html:12` |  |
| res-13 | Build 1: naming drift resolved in splash, title, chrome | PASS |  | `index.html:33`, `src/ui/BootSplash.tsx:14` |  |
| res-14 | Build 2: Export dialog Night-washed, preview stays white | PASS |  | `src/ui/ExportDialog.module.css:121` |  |
| res-15 | Build 3: --chrome-bottom introduced; selection bar flip migrated | PASS |  | `src/ui/chrome/useChrome.ts:213`, `src/ui/SelectionBar.tsx:93`, `src/index.css:57` |  |
| res-17 | Build 4: above-dock layers mutually exclusive | PASS |  | `src/ui/Toolbar.tsx:143` |  |
| res-21 | Build 8: max-height 560px caps sheet at Peek/Half | PASS |  | `src/ui/chrome/useChrome.ts:111`, `src/ui/chrome/PanelHost.tsx:23`, `src/ui/chrome/PanelHost.tsx:84` |  |
| res-26 | Build 11: selection controls as a sheet section on Compact | PASS |  | `src/ui/Toolbar.tsx:141`, `src/ui/chrome/OptionsPanel.tsx:206` |  |
| res-28 | Build 13: inline Save/Export/Search cluster at Large+ | PASS |  | `src/ui/chrome/useChrome.ts:71`, `src/ui/chrome/BottomBar.tsx:358` |  |
| res-31 | Build 15: direct Export video path | PASS |  | `src/ui/menu/moreMenu.ts:70`, `src/ui/chrome/BottomBar.tsx:367` |  |
| res-32 | Build 16: accent ring on Play while playing, 1.5px, no glow | PASS |  | `src/ui/chrome/chrome.module.css:107` |  |
| res-36 | Key badges hidden below Large, shown Large/XL | PASS |  | `src/ui/chrome/useChrome.ts:70`, `src/ui/chrome/ToolChip.tsx:90` |  |
| res-38 | Tool grid arrow-key navigable with aria-pressed | PASS |  | `src/ui/chrome/ToolChip.tsx:35`, `src/ui/chrome/ToolChip.tsx:79` |  |

## UI/UX.md

| id | Check | Verdict | Severity | Evidence | Deviation |
|---|---|---|---|---|---|
| uiux-08 | Dialogs: focus trap + Esc | PARTIAL | major | `src/engine/input.ts:2036`, `src/ui/ExportDialog.tsx`, `src/ui/SettingsDialog.tsx:30` | Esc closes Export, Settings, and Shortcuts. None of them traps focus |
| uiux-02 | Icon buttons 36x36, inner radius 8px | FAIL | minor | `src/ui/chrome/chrome.module.css:76` | Size comes from --chrome-target (OK). The radius is 10px |
| uiux-03 | Dock and side panel: no shadow | FAIL | minor | `src/ui/chrome/chrome.module.css:303` | The dock is clean, but the overlay side panel has `box-shadow: -14px 0 34px rgba(0,0,0,0.34)` |
| uiux-09 | Visual don't: cookie banners | FAIL | minor | `src/landing/ConsentBar.tsx:5`, `src/landing/Landing.tsx:2`, `src/go/GoView.tsx:59` | A consent bar renders on the landing and /go pages (it may be legally required for ads consent) |
| uiux-13 | Laser cursor uses the heart/laser red #c0392b | FAIL | minor | `src/App.module.css:46` | The cursor SVG uses `fill='red'` (#ff0000) |
| uiux-11 | Visual don't: replacing Rough.js shapes with flat geometry | UNCLEAR | minor | `src/engine/migrate.ts:56` | Rough.js is removed: roughDraw.ts is deleted and `seed` is stripped. UI/UX.md:352 says to keep it; the audit prompt says to remove it |
| uiux-12 | Keyboard badges hide below 1366px | UNCLEAR | minor | `src/ui/chrome/useChrome.ts:70` | The code uses 1440 (RESPONSIVE Large). UI/UX.md says 1366 |
| uiux-01 | Night tokens in src/index.css | PASS |  | `src/index.css:9` |  |
| uiux-04 | Selection bar shadow 0 8px 28px rgba(0,0,0,0.34) | PASS |  | `src/ui/SelectionBar.module.css:13` |  |
| uiux-05 | Cursors per tool | PASS |  | `src/App.module.css:18`, `src/App.module.css:46` |  |
| uiux-06 | Live default on, `ic-live`, pauses when tab hidden | PASS |  | `src/engine/live.ts:20`, `src/engine/live.ts:36`, `src/engine/live.ts:61` |  |
| uiux-07 | Export video copy strings verbatim | PASS |  | `src/ui/ExportDialog.tsx:215`, `src/ui/ExportDialog.tsx:263`, `src/ui/ExportDialog.tsx:503` |  |
| uiux-10 | Tool id `pen` labelled Pencil | PASS |  | `src/ui/radial/ringTools.ts:25` |  |

## PROJECT.md

| id | Check | Verdict | Severity | Evidence | Deviation |
|---|---|---|---|---|---|
| proj-05 | 1px node stroke via token | FAIL | minor | `src/engine/theme.ts:10`, `src/engine/archIcons.ts:289` | STROKE_NODE is declared and never used. The node border uses the literal `ctx.lineWidth = 1` |
| proj-22 | Video defaults: 6s length, 1920x1080, Theme background | FAIL | minor | `src/engine/exportVideo.ts:44`, `src/engine/exportVideo.ts:45`, `src/engine/exportVideo.ts:46` | DEFAULT_VIDEO is 4s, 720p, white, so Pro users start at Free settings |
| proj-26 | Grid at 48 world units | FAIL | minor | `src/engine/render.ts:495`, `src/engine/snap.ts:7` | The grid step is SNAP_GRID 8 (32 below 0.8x zoom) |
| proj-08 | Port dot 9/11px and hit 34/44px as two values from one source | PARTIAL | minor | `src/engine/ports.ts:21`, `src/engine/ports.ts:25`, `src/ui/ports/ports.module.css:21`, `src/ui/ports/ports.module.css:29`, `src/ui/ports/ports.module.css:104` | The rendered values are correct, but they are CSS literals. portVisualPx/portHitPx are used only by ports.test.ts, so the test does not guard the rendered size |
| proj-29 | Not in product: template library | UNCLEAR | minor | `src/engine/templates.ts:34` | Templates ship. PROJECT.md:238 forbids a template library; UI/UX.md:174 lists templates in the side panel |
| proj-15 | Paths follow shapes during drag | RUNTIME |  | `src/engine/connectors.ts:149` |  |
| proj-18 | Two selected + Enter connects | RUNTIME |  | `src/engine/input.ts:2196`, `src/ui/SelectionBar.tsx:20` |  |
| proj-01 | Node 150x56, used at every placement site | PASS |  | `src/engine/theme.ts:5`, `src/engine/snap.ts:5`, `src/engine/shapes.ts:380`, `src/engine/placeSize.ts:51`, `src/engine/templates.ts:136` |  |
| proj-02 | Node radius 7 | PASS |  | `src/engine/archIcons.ts:283` |  |
| proj-03 | Kind coded by 4px accent bar, not fill | PASS |  | `src/engine/archIcons.ts:287`, `src/engine/archIcons.ts:299` |  |
| proj-04 | External systems use a dashed border | PASS |  | `src/engine/archIcons.ts:291` |  |
| proj-06 | 1.6px wire / 2.4px bulk data | PASS |  | `src/engine/render.ts:1051` |  |
| proj-07 | Plex Sans 12.5/500 labels, Plex Mono 10.5 runtime facts | PASS |  | `src/engine/archIcons.ts:312`, `src/engine/archIcons.ts:319` |  |
| proj-09 | Ports on hover (fine) / on selection (coarse) | PASS |  | `src/ui/ports/PortsOverlay.tsx:78` |  |
| proj-10 | Below 60% zoom: ports hide, one Connect handle | PASS |  | `src/engine/ports.ts:12`, `src/ui/ports/PortsOverlay.tsx:154`, `src/ui/ports/PortsOverlay.tsx:179` |  |
| proj-11 | Dragged side pinned; body drop leaves target side null | PASS |  | `src/engine/connect.ts:215`, `src/engine/connect.ts:268` |  |
| proj-12 | Empty-canvas drop: quick-add, Recent first, one undo step | PASS |  | `src/engine/connect.ts:271`, `src/ui/ports/PortsOverlay.tsx:150`, `src/engine/connect.ts:181` |  |
| proj-13 | Orthogonal route: 22px stub, 9px corners | PASS |  | `src/engine/ports.ts:121`, `src/engine/ports.ts:140` |  |
| proj-14 | Endpoints store component ids + side, not coordinates | PASS |  | `src/engine/types.ts:217`, `src/engine/types.ts:228`, `src/engine/connectors.ts:114` |  |
| proj-16 | Deleting a component deletes its connectors; one undo restores both | PASS |  | `src/engine/selection.ts:1052`, `src/engine/selection.ts:1074` |  |
| proj-17 | Stroke inside A -> leaves A -> ends inside B becomes a connector | PASS |  | `src/engine/ports.ts:166`, `src/engine/ports.ts:169`, `src/engine/input.ts:590` |  |
| proj-19 | Pencil: no smoothing, pressure floor, speed, tilt | PASS |  | `src/engine/pen.ts:55`, `src/engine/pen.ts:56`, `src/engine/pen.ts:36` |  |
| proj-20 | Six widths Thin..Extra bold, 2-18px | PASS |  | `src/ui/store.ts:153`, `src/ui/store.ts:158` |  |
| proj-21 | Flow particles ~86 u/s; 2/3/4 pills by length | PASS |  | `src/engine/live.ts:21`, `src/engine/live.ts:134` |  |
| proj-23 | 30fps; sizes 1280x720 / 1920x1080 / 1080x1080; lengths 4/6/8 | PASS |  | `src/engine/exportVideo.ts:34`, `src/engine/exportVideo.ts:37`, `src/ui/ExportDialog.tsx:62` |  |
| proj-24 | Free 720p/4s/watermark vs Pro | PASS |  | `src/engine/exportVideo.ts:56`, `src/engine/exportVideo.ts:57` |  |
| proj-25 | Zoom 0.05x-24x | PASS |  | `src/engine/types.ts:283`, `src/engine/types.ts:284` |  |
| proj-27 | 60 architecture stamps | PASS |  | `src/engine/stamps.ts` |  |
| proj-28 | Ink palette hexes | PASS |  | `src/ui/chrome/tools.ts:121` |  |

## Blocking

None. No finding stops a later build-order step, and stored data is not being corrupted: `migrate.ts:56-59` strips `seed` on load and has a test at `migrate.test.ts:88-95`.

The most severe **major** items, in fix order:
1. **res-02**: Play is not visible by default on any touch device or window narrower than 1100px. The radial replaces the dock, and Play renders only while the ring is open.
2. **res-23 / res-35**: the class model is 600/1100 with sheet / overlay / always-on rail, instead of 600/1024/1440/1920 with the sheet at every class. Steps 9, 10 and 14 were built against that model.
3. **res-25**: the Compact primary bar has 8 controls instead of 5, and it has no active-tool slot.
4. **res-11**: the sheet snap is elastic (`cubic-bezier(0.22, 1.42, …)` at 520ms) and rubber-bands. RESPONSIVE.md rejects this explicitly.
5. **res-19 / res-01**: coarse sizing in CSS uses primary `pointer: coarse` (iPad with a trackpad misses it), and swatch, nib, seg and mode buttons are below the 36/44 floor.
6. **mech-06 / uiux-08**: the closed overlay panel stays in the Tab order (`aria-hidden` without `inert`), and no dialog traps focus.

## Runtime checks still required

- res-20: on an iPad (no trackpad), open every flyout and panel and confirm that nothing needs hover to show its purpose.
- res-33: at 1x and 2x DPR, screenshot the dock and check that the Play triangle's glyph centre lines up with its neighbours.
- res-41: at 360×800 with touch, turn the floating toolbar off (More → Floating toolbar), then confirm the bottom bar does not overflow horizontally and Play is reachable with a thumb.
- res-42: at 390×844 in a notched simulator, confirm the bar clears the home indicator and the sheet peek leaves paper visible.
- res-43: at 844×390 with touch, drag the sheet up and confirm it stops at Half and chrome stays under 40% of the height.
- res-44: at 768×1024 with touch, confirm 44px targets on the overlay panel tab, swatches and nibs.
- res-45: on an iPad in landscape (1024×768), confirm whether you get the radial or the dock, and that palm rejection works while drawing with the pencil.
- res-46: in a 1024×768 desktop window with a mouse, confirm the radial replaces the dock (policy width < 1100) and decide whether that is intended.
- res-47: at 1280×800 with a mouse, select a shape near the bottom edge and confirm the selection bar flips above it without hitting the hint pill.
- res-48: at 1440×900, confirm key badges show in the tool grid and the Save/Export/Export video/Search cluster is inline.
- res-49: at 2560×1440, confirm whether the 280px rail is acceptable, given RESPONSIVE.md says "no right panel".
- res-50: at 1440×900 and 200% browser zoom, confirm the layout drops to sheet mode and stays usable.
- res-51: run splash → Play particles → select a shape → Export → Video tab → reload `/` and confirm it is still Night.
- proj-15: drag a component with two port connectors and confirm the orthogonal route updates on every frame, not only on release.
- proj-18: select two components, press Enter, and confirm one connector appears and one undo removes it.

## Unclear spec

- **mech-11**: the audit prompt says "`localStorage|sessionStorage` — unavailable where artifacts run", while PROJECT.md says "Preference stored in `localStorage` (`ic-live`)". Reading A: localStorage must go. Reading B: it is a required, intended store, and the grep is advisory.
- **res-09**: RESPONSIVE.md rejects "A theme picker, accounts UI, share glyph, or cloud icon", while PROJECT.md says "Choose it in More → Settings" and "Sign in with Google is required". Reading A: remove the Theme chips and the Account row. Reading B: the reject covers only a public theme switcher and multi-user accounts.
- **res-16**: RESPONSIVE.md says "Every floating element reads `--chrome-bottom`: … the hint pill's own offset". Reading A: the hint sits at `--chrome-bottom` minus its own height. Reading B: the hint is an input to `--chrome-bottom`, so it is exempt.
- **uiux-11**: UI/UX.md lists "Replacing Rough.js shapes with flat Material geometry" as a don't, while the audit prompt's zero-hit grep bans `roughjs`. Reading A: Rough.js should still render shapes. Reading B: the UI/UX.md line is stale, and the clean geometry is correct.
- **uiux-12**: UI/UX.md says "Keyboard badges on tool buttons hide below **1366px**", while RESPONSIVE.md says "Keyboard badges return at Large" (1440). Reading A: 1366. Reading B: 1440, which the code uses.
- **proj-29**: PROJECT.md lists "Template library" under "Not in the product", while UI/UX.md says "grouped stamp tiles, templates, and zones". Reading A: remove `templates.ts`. Reading B: a few starter layouts are not a "library".

## Outside the specs (not graded)

- `src/ui/Toolbar.module.css` (~840 lines, including the dead `.optBar` and `.smoothBtn`) is imported only by `src/ui/icons.tsx:3` for 2 class names. Most of it looks dead.
- The build warns `[INEFFECTIVE_DYNAMIC_IMPORT]`: `exportVideo.ts` is imported dynamically by `ExportDialog.tsx` and also statically, so the chunk split does nothing.
- The dock adds Steps, a ⌘K command palette and a zoom chip (`BottomBar.tsx:381-397`). None of them is in PROJECT.md's feature list, and RESPONSIVE.md says "Nothing here adds a feature".
