# FIXES

Fixes for every `FAIL`, `PARTIAL` and `MISSING` item in `AUDIT.json`, done in the group order from `fix-prompt.md`. Every group passed `npx tsc --noEmit -p tsconfig.app.json && npm test && npm run build` before the next one started.

Final gate (after the runtime pass below): tsc is clean, `npm test` runs 189 src tests and 6 server tests with 0 failures, and the build passes. Before this work, `npm test` ran 141 tests and skipped the server suite.

Nothing is committed.

## Group A: test harness

| Item | Where | Test | Before → after |
|---|---|---|---|
| mech-15 | `package.json:10`, `package.json:11` | `src/testHarness.test.ts` "npm test runs every src test file and the server tests" | A hand-written file list skipped `server/src/lib.test.js` and any new folder. → `test:src` runs the quoted glob `'src/**/*.test.ts'`, `test:server` runs the server suite, and `test` runs both. |

## Group B: size classes and one panel host

| Item | Where | Test | Before → after |
|---|---|---|---|
| res-35 | `src/ui/chrome/useChrome.ts:26`–`29` (`MEDIUM_MIN`…`XL_MIN`), `:39` `sizeClassFor`; `src/ui/radial/policy.ts:11` | `useChrome.test.ts` "each width lands in its RESPONSIVE.md device class", "Expanded branches on pointer: 44px for any-pointer coarse, 36px for fine", "Large and XL keep 36px targets and add key badges and the inline cluster", "the bar floats from 1024px with a fine pointer"; `policy.test.ts` "a fine-pointer window switches to the dock at the 1024px Expanded boundary" | Breakpoints were 600 and 1100. → Five classes at 600/1024/1440/1920, `data-size` on `<html>`, and the radial policy switches at 1024. |
| res-23 | `src/ui/chrome/PanelHost.tsx` (the sheet is the only host); `src/App.module.css` `.viewport { width: 100% }` | `panelHost.test.ts` "the options sheet renders at every class and no rail or overlay exists", "selection controls sit in the sheet at Compact and Medium and float from Expanded" | The sheet was used below 600 only, with an overlay at 600–1099 and an always-on rail from 1100. → The sheet is used at every class. `.rail`, `.overlay`, `.tab` and `--rail-width` are deleted. |
| uiux-03 | `src/ui/chrome/chrome.module.css` (overlay rules deleted) | `panelHost.test.ts` "the options sheet renders at every class and no rail or overlay exists" (asserts no `-14px` shadow) | The overlay panel had a drop shadow. → The overlay is gone, and no chrome surface has a drop shadow. |
| res-30 | `src/ui/chrome/ArchLibrary.tsx:21` `archColumns` | `panelHost.test.ts` "the Arch library uses three columns only at the Full snap" | 3 columns were keyed to width ≥ 1920. → 3 columns at the Full snap at every class, 2 otherwise. |

## Group C: primary bar and Play

| Item | Where | Test | Before → after |
|---|---|---|---|
| res-25 | `src/ui/chrome/BottomBar.tsx:239` `barTier`, `:232` `toolsSlotSnap`; `src/ui/chrome/ToolChip.tsx` (`active` prop); `src/ui/menu/moreMenu.ts:90` (`zoom-fit`, `zoom-selection`) | `bottomBar.test.ts` "Compact has five 44px slots: Undo, Play, active tool, Tools, More", "Medium has eight slots, and Steps and the command key stay hidden below Expanded", "Expanded keeps the full dock with zoom, Steps and the command key", "Redo and zoom move into More below Expanded" | Compact rendered 8 controls with a fixed Pencil, and there was no Medium tier. → Compact has [Undo][Play][active tool][Tools][More], Medium has 8 slots, and Redo and Zoom move into More below Expanded. |
| res-02 | `src/ui/radial/ToolRing.tsx:165` `PinnedPlay`; `src/ui/radial/radial.module.css:24` `.pinnedPlay` | `bottomBar.test.ts` "with the radial on and the ring closed, exactly one Play control is on screen" | Play existed only inside the closed ring, so it was not on screen. → Play is pinned beside the puck while the ring is closed, at the same angle it takes on the ring. The bloom spring (420/26/1) is unchanged. |

## Group D: sheet snaps, motion, safe areas

| Item | Where | Test | Before → after |
|---|---|---|---|
| res-22 | `src/ui/chrome/PanelHost.tsx:10` `PEEK_H = 88` | `sheet.test.ts` "Peek is 88px and the snap points use it" | Peek was 96px. → 88px. Half 45vh and Full 88vh are unchanged. |
| res-24 | `src/ui/store.ts:60` `SheetSnap` gains `"hidden"`; `src/ui/chrome/PanelHost.tsx:36` `pickSnap`; `src/ui/chrome/BottomBar.tsx:232` `toolsSlotSnap` | `sheet.test.ts` "a strong downward flick from Peek hides the sheet and the Tools slot brings it back to Peek" | There was no hidden snap, and dragging rubber-banded below Peek. → A downward flick from Peek hides the sheet down to its handle strip. The Tools slot and the handle bring it back. |
| res-11 | `src/ui/chrome/PanelHost.tsx:13` `SHEET_SNAP_TRANSITION = "height 180ms ease-out"`; `ELASTIC` and rubber-banding removed | `sheet.test.ts` "the sheet drag is clamped and snaps with a damped 180ms ease-out" | `520ms cubic-bezier(0.22, 1.42, 0.28, 1)` (overshoot) and RUBBER 0.28. → 180ms ease-out with a clamped drag. |
| res-34 | `src/ui/chrome/chrome.module.css:25` (`.bar` is `opacity 180ms ease-out, transform 180ms ease-out`); `src/ui/menu/menu.module.css` (the toggle knob animates only `background-color 150ms ease-out`) | `sheet.test.ts` "chrome motion stays within 150-200ms ease-out with no overshoot" | Durations mixed 120–520ms with `ease`, a material curve and an overshoot curve. → Chrome, menu and selection-bar motion is 150–200ms ease-out only. |
| res-39 | `src/ui/chrome/chrome.module.css:676` (reduced-motion block); `src/ui/menu/menu.module.css` (reduced-motion block) | `sheet.test.ts` "reduced motion keeps only a 120ms opacity fade on chrome, with no transform" | The bar's transform transition still ran at 120ms. → `transition: opacity 120ms` only, with no translate. |
| res-40 | `src/ui/chrome/chrome.module.css:41` (floating bar bottom inset), `:321`–`322` (sheet left/right/bottom insets) | `sheet.test.ts` "the sheet and the floating bar respect safe-area insets" | The sheet and the floating bar had no safe-area insets. → Both use `env(safe-area-inset-*)`. |

## Group E: focus, inert, pointer media, hit targets

| Item | Where | Test | Before → after |
|---|---|---|---|
| uiux-08 | `src/ui/useFocusTrap.ts:27` `trapFocus`, `:60` `useFocusTrap`; `src/ui/ExportDialog.tsx:89`, `src/ui/SettingsDialog.tsx:25`, `src/ui/AccountSheet.tsx:30`, `src/ui/DocumentsSheet.tsx:24` | `useFocusTrap.test.ts` "the trap focuses the first control, cycles Tab both ways, and restores the opener", "focus that escapes the container is pulled back in", "every modal and the Full sheet use the shared trap" | No dialog trapped focus. → One shared hook. It focuses the first control, keeps Tab and Shift+Tab inside, pulls escaped focus back, and returns focus to the opener on close. Checked in the browser on the Shortcuts modal. |
| res-18 | `src/ui/ShortcutsModal.tsx:11` | same three `useFocusTrap.test.ts` tests | The modal had no focus trap and no initial focus. → It is trapped and focuses Close when it opens. |
| res-37 | `src/ui/chrome/PanelHost.tsx:145` `useFocusTrap(sheetRef, modal)` | `useFocusTrap.test.ts` "every modal and the Full sheet use the shared trap" | Focus was not contained at Full. → It is trapped at Full. Esc and the handle keys are unchanged. |
| mech-06 | `src/ui/chrome/PanelHost.tsx:238` `{...inertProps(hidden)}`; `src/ui/inert.ts:3` | `targets.test.ts` "mech-06: no element in src/ui hides itself with a dynamic aria-hidden"; `sheet.test.ts` "the hidden sheet keeps its handle and makes the body inert" | The closed overlay used `aria-hidden` and stayed in the Tab order. → The overlay is gone, the hidden sheet body is `inert`, and no `aria-hidden={…}` remains in `src/ui`. |
| res-19 | `src/ui/chrome/chrome.module.css:684`, `src/ui/SelectionBar.module.css:237`, `src/ui/ExportDialog.module.css:401`, `src/ui/ports/PortsOverlay.tsx:60`, `src/engine/placeSize.ts:20`, `src/engine/textStyle.ts:44` | `targets.test.ts` "res-19: coarse sizing uses any-pointer" | CSS bumps, the ports overlay and the placement size used primary `pointer: coarse`. → `any-pointer: coarse`. `input.ts:114` (ink sample threshold), `:348` (long press) and `:1746` (hover port reveal) are gesture logic, so they keep `pointer: coarse`. |
| res-01 | `src/ui/chrome/chrome.module.css:400` (`.swatch::after`, `.nib::after` hit pads), `:466` `.seg`, `:493` `.modeBtn`, `:542` Arch `--row-h`, `:627` `.archSearch`, `.archClear`, `.sizeRow`, `.menuItem`; `src/ui/SelectionBar.module.css:200` (`button.action::after` and the other button pads), `:210` `label.action` | `targets.test.ts` "res-01: panel controls size to --chrome-target", "res-01: swatch and nib pad their hit area to --chrome-target", "res-01: selection bar buttons pad their hit area to --chrome-target" | Swatch 22, nib 28, seg 28, modeBtn 32, Arch search 32, Arch rows 34 and selection-bar buttons 18–28, with no padded hit area. → Each control is at least `var(--chrome-target)` (36 fine, 44 coarse). Swatches and nibs keep their visual size and get a centred `::after` hit pad. In the browser, a swatch measured 28px visually with a 44×44 hit area. The opacity `<label>` uses `min-height` instead, because a pad would cover its range input. |

## Group F: tokens and literals

| Item | Where | Test | Before → after |
|---|---|---|---|
| mech-08 | `src/index.css:4` (the only `88px`); `src/ui/Minimap.module.css:4`, `src/ui/StepsPanel.module.css:4`; `src/ui/chrome/useChrome.ts:238`, `:241` | `literals.test.ts` "mech-08: 88px lives only in the --chrome-bottom @property" | `88px` appeared in 6 places. → It appears only in the `@property --chrome-bottom` initial value (plus the unrelated `landing.css` section padding). The theme duplicates and CSS fallbacks are gone, and `chromeBottomPx` falls back to `0`. |
| proj-05 | `src/engine/archIcons.ts:289` | `tokens.test.ts` "proj-05: the node border strokes with STROKE_NODE" | `ctx.lineWidth = 1`. → `ctx.lineWidth = STROKE_NODE`. |
| proj-08 | `src/ui/ports/PortsOverlay.tsx:29` `portVars`, `:208`; `src/ui/ports/ports.module.css:22`–`23` | `literals.test.ts` "proj-08: port dot and hit sizes come from ports.ts through CSS variables" | The CSS hard-coded 9/11/34/44. → `--port-dot` and `--port-hit` come from `portVisualPx` and `portHitPx`. `ports.ts` is unchanged. Quick-add tiles use `--chrome-target`. |
| proj-26 | `src/engine/theme.ts:15` `GRID_STEP = 48`, `:18` `gridStep`; `src/engine/render.ts:494` | `tokens.test.ts` "proj-26: the board grid draws at GRID_STEP 48 and doubles when zoomed out" | The grid drew at SNAP_GRID 8 (32 below 0.8×). → 48 world units, 96 below 0.8×. SNAP_GRID stays 8 for snapping. |
| proj-22 | `src/engine/exportVideo.ts:44`–`46` | `tokens.test.ts` "proj-22: Pro video starts at 6s, 1080p, theme background", "proj-22: Free video stays at 4s, 720p, watermarked" | `DEFAULT_VIDEO` was 4s, 720p, white. → 6s, 1080p, theme. `clampVideoSettings` still forces Free to 4s, 720p and the watermark. |
| res-10 | `src/engine/theme.ts:13` | `tokens.test.ts` "res-10: snap guides use the single accent" | `GUIDE_COLOR` was `#e23d8c`. → `#6965db`, the accent. |
| uiux-02 | `src/ui/chrome/chrome.module.css:76` | `literals.test.ts` "uiux-02: icon buttons use an 8px inner radius" | `.btn` radius was 10px. → 8px. |
| uiux-13 | `src/App.module.css:46` | `literals.test.ts` "uiux-13: the laser cursor uses the laser red" | `fill='red'`. → `fill='%23c0392b'`. |
| mech-01 | `src/engine/laser.ts:16` | `tokens.test.ts` "mech-01: the laser trail does not streamline input" | `streamline: 0.4`. → `streamline: 0`. The remaining grep hits are justified: `pen.ts:56` and `laser.ts:16` disable streamlining (the library defaults to 0.5, so the key must stay), `migrate.ts:56`/`:59` is the seed-stripping shim, `vite.marketing-guard.ts:3` is a ban list, and the rest are tests and spec docs. |

## Group G: remaining options

| Item | Where | Test | Before → after |
|---|---|---|---|
| res-27 | `src/ui/chrome/panelContext.ts:8`, `:13`; `src/ui/chrome/OptionsPanel.tsx:141` `ArrowControls`, `:226`; `src/ui/radial/tool-options.ts:33` (`ROUTES`/`HEADS` exported and reused) | `panelContext.test.ts` "res-27: the arrow tool shows route, line and heads above the library", "annotate and the eraser take the panel; every other tool opens the library" | With the arrow tool active, the panel showed only the Arch library. → An Arrow section with Route (Straight/Curve/Z), Line (Solid/Dashed) and Heads (None/End/Both) sits above the library. It uses the store setters and also applies to the selection. |
| res-29 | `src/ui/chrome/BottomBar.tsx:176`; `src/ui/chrome/chrome.module.css:220` `.exportCaret`; `src/ui/icons.tsx` `CaretIcon` | `bottomBar.test.ts` "res-29: at Large and XL, Export carries a caret that opens Video" | Video was a separate "Export video" text button. → Export opens Page, and an attached caret (`aria-label="Export video"`, `var(--chrome-target)` square, so at least 36px) opens Video. In the browser it measured 44×44 on a coarse pointer. |

## Runtime checks

Every `RUNTIME` item was run in the browser pane at its stated viewport, using CDP device metrics, safe-area overrides, and real or synthetic pointer and key events. Wherever a check failed, the fix has a test in `src/ui/runtime.test.ts`.

| Item | Viewport / flow | Result | Fix (where → test) |
|---|---|---|---|
| res-41 | 360×800 | PASS: no horizontal overflow, 5 Compact slots, Play is 44px. | none |
| res-42 | 390×844, 34px bottom inset | PASS after fix: the lowest button clears the inset, and 80% of the screen stays paper. | The bar's `ResizeObserver` watched the content box, so padding growth from the safe-area inset left `--bar-height` and `--chrome-bottom` stale (91/191 → 107/207 once fixed). `src/ui/Toolbar.tsx:58` `box: "border-box"` → "res-42: toolbar observes its border box…" |
| res-43 | 844×390, 21px inset | PASS after fix: the sheet drag clamps at Half, and chrome covers 39.5% with the dock (was 44%) or 23% with the radial. | `src/ui/chrome/chrome.module.css:715` `@media (max-height: 560px)` trims bleed-dock padding to the inset → "res-43: short landscape trims dock padding…" |
| res-44 | 768×1024 coarse | PASS after fix: every sheet and bar hit area is at least 44px. | `.seg` gains `min-width: var(--chrome-target)` (`chrome.module.css:466`; "Z", "End" and "Part" were under 44px wide). The notice Dismiss button gains min 44px and the notice clears the top inset (`src/App.module.css:77`, `:98`). → "res-44: segmented options and the notice dismiss…" |
| res-45 | 1024×768 coarse | PASS: the radial is the default by policy. With the radial off, the dock shows the full Expanded set of 11 controls at 44px. | none (palm rejection needs hardware) |
| res-20 | coarse, all surfaces | PASS after fix: no hover-only reveals. Sticky hover tints were unguarded in ports, the export dialog and menus. | `:hover` moved into `@media (hover: hover) and (pointer: fine)` in `ports.module.css:92`, `ExportDialog.module.css:194`/`:241`/`:298`/`:310`, and `menu.module.css:102` → "res-20: every :hover tint is guarded…" |
| res-46 | 1024×768 fine | PASS: floating dock, 36px targets, radial off. | none |
| res-47 | 1280×800 | PASS after fix: the selection bar no longer enters the chrome. Before, it intruded 108–128px when a shape ended 40–60px above the chrome. | The flip test used a fixed height. It now uses the measured bar height (`src/ui/SelectionBar.tsx:87` `shouldFlip`, `:229` `barH`) → "res-47: selection bar flips above…" |
| res-48 | 1440×900 | PASS: class `large`, 36px targets, key badges, inline Save/Export/video caret/Search, no overflow. | none |
| res-49 | 2560×1440 | PASS: no right panel, and the canvas spans the full width. | none |
| res-50 | 720×450 (1440×900 at 200% zoom) | PASS: Medium, the sheet stops at Half, no overflow; chrome covers 20% with the radial or 30% with the dock. | none |
| res-33 | Play glyph | PASS after fix: the glyph box was offset +2.17px, which stacked with the CSS nudge. It is now +1px. | `src/ui/icons.tsx` PlayIcon path `M6.8 5.6v12.8L17.2 12Z` (box-centred) plus the existing `.playGlyph translateX(1px)` → "res-33: play glyph is box-centred…" |
| res-51 | live → select → export video → reload | PASS: Export opens on the Video tab with focus inside. Free clamps to 4s/720p with the Theme background. Reload keeps the night theme. | none |
| proj-15 | drag `s-lb` (5 connectors), select tool | PASS: `connectorPath` changed on 12 of 12 drag frames. The move was undone in one step, and the shape is back at (288, 240). | none |
| laptop (user report) | 1366×690, sheet at Full | FIXED: the sheet spanned the whole window (1366×607), covered the canvas, and stretched the pen-size rows. | `src/ui/chrome/chrome.module.css` `@media (min-width: 1024px) .sheet { max-width: 560px; margin-inline: auto }` → "laptop: from Expanded the options sheet is capped and centred…" |
| proj-18 | select `s-web` + `s-phone`, press Enter | PASS: connectors went 20 → 21 as one undo entry, and one undo returned them to 20. | none |

## Not touched (by instruction)

| Item | Reason |
|---|---|
| mech-11 | UNCLEAR. PROJECT.md requires `localStorage` (`ic-live`, `ic-theme`). |
| res-09 | UNCLEAR. PROJECT.md requires Theme chips and Account. |
| res-16 | UNCLEAR. The hint pill is an input to `--chrome-bottom`. |
| uiux-11 | UNCLEAR. Rough.js versus clean geometry. |
| uiux-12 | UNCLEAR. Key-badge breakpoint. |
| proj-29 | UNCLEAR. Template library. |
| uiux-09 | NOT DONE. `fix-prompt.md` says to keep the landing consent bar because it may be legally required. |

## Needs hardware

These need a device check that this environment cannot do:

- res-19 and res-01 on an iPad with a trackpad: confirm the 44px sizes apply. The Electron browser pane here reports `any-pointer: coarse`, and 44px targets were confirmed there.
- res-24 with a real touch flick on the sheet handle.
- res-40 in a notched simulator or device.
- res-42 on a real notched phone: the safe-area behaviour was verified with CDP inset overrides.
- res-45 palm rejection: needs an iPad with Apple Pencil.
- res-20 on a real iPad: confirm hover tints don't stick after a tap.
