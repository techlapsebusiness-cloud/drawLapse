# Cursor prompt — fix the audit findings

Paste everything below the line into Cursor (Agent mode) at the repo root.

---

Fix every `FAIL`, `PARTIAL` and `MISSING` item in `AUDIT.json`. `AUDIT.md` has the same items with evidence. The specs are `RESPONSIVE.md` (the plan; it wins over `UI/UX.md` on layout), `UI/UX.md` and `PROJECT.md`. Read all three, plus `AUDIT.md`, before you edit anything.

## Rules

- **One fix, one test.** Every item below must end with a test in the existing runner (`node --test`, see `package.json` → `test`) that fails before your change and passes after. For CSS rules, the test reads the `.module.css` file and asserts on the rule, the way `src/ui/radial/*.test.ts` already does. For numeric tokens, assert that the constant is the value the code actually uses, not only that it is declared.
- Use the existing tokens (`src/index.css`, `src/engine/theme.ts`, `--chrome-target`, `--chrome-bottom`). Add no new hardcoded literals where a token exists.
- Do **not** touch the items marked `UNCLEAR` (mech-11, res-09, res-16, uiux-11, uiux-12, proj-29). They are waiting on a product decision.
- Do **not** remove the landing consent bar (uiux-09). It may be legally required, so leave it alone.
- Do not change anything that is `PASS`, especially in `src/engine/ports.ts`, `connect.ts`, `connectors.ts`, `pen.ts`, `live.ts` and `migrate.ts`.
- Keep the radial toolbar. Keep its bloom spring (420/26/1). `UI/UX.md` principle 9 exempts it from the motion rules.
- Work in the order below. Later steps depend on earlier ones. After each group, run `npx tsc --noEmit -p tsconfig.app.json && npm test && npm run build`. Do not move on while any of them fails.
- Do not report an item as done unless you can cite the `file:line` that fixes it and the test that covers it.

## Group A — test harness (do first)

**mech-15.** `npm test` uses a hand-written glob, so `server/src/lib.test.js` and any future test folders are skipped. Change it to run every `src/**/*.test.ts` (quote the glob so Node expands it), and add a `test:server` script that runs `server/src/lib.test.js`. Make `npm test` run both. Confirm that the test count goes up.

## Group B — layout model (RESPONSIVE.md "Device classes" and "Layout per class")

**res-35. Breakpoints.** In `src/ui/chrome/useChrome.ts`, replace the 600/1100 model with the five classes: Compact `<600`, Medium `600–1023`, Expanded `1024–1439`, Large `1440–1919`, XL `≥1920`.
- Expose a `sizeClass` field on `Chrome`.
- `barModeFor` (line 41) and `canUseRadial` (`src/ui/radial/policy.ts:10`) must use 1024, not 1100.
- Expanded keeps branching on pointer: 44px targets for `any-pointer: coarse`, 36px for fine.
- Test: one `chromeFrom` case per class, plus both Expanded pointer cases.

**res-23. Bottom sheet at every class; no always-on right panel.** In `PanelHost.tsx`:
- Delete the `rail` and `overlay` modes (lines 142–182), the `.rail`, `.overlay` and `.tab` CSS, `railWidth`, `--rail-width` and every reader of it.
- The sheet renders at every class.
- Selection controls are a sheet section at Compact and Medium (`compactSelect = sizeClass is compact or medium`), and the floating `SelectionBar` is used at Expanded and above (`Toolbar.tsx:141`).
- Test: `PanelHost` renders the sheet at 400, 800, 1280 and 2560px, and nothing renders with a rail or overlay.
- This also clears uiux-03 (the overlay shadow), the overlay half of res-39 and res-40, and `chrome.module.css:297` from mech-08. Confirm that each is gone.

**res-30.** `ArchLibrary.tsx:200` uses 3 columns when the sheet is at the Full snap (at every class), and 2 columns otherwise. Do not key it to `chrome.xl`.

## Group C — the bottom bar and Play (RESPONSIVE.md "Two-tier dock")

**res-25. Compact primary bar.** It has exactly 5 slots, 44px each: `[Undo] [Play] [active tool] [Tools] [More]`.
- Slot 3 shows the **currently active** tool's icon (pen and eraser included). Tapping it opens the tool grid, and the grid must include Pencil and Eraser.
- Slot 4, "Tools", opens the sheet at Half.
- Redo, Zoom and Ink move to More and the sheet peek row. Redo already exists in More for compact.
- **Medium** shows 8 slots: Undo, Redo, Play, Pencil, Eraser, tool chip, ink chip, More. Zoom goes to More.
- Steps and ⌘K are hidden below Expanded.
- Test: count the interactive controls rendered by `BottomBar` per class, and assert that Play is the 2nd control at Compact.

**res-02. Play is never hidden.** While the radial is active and the ring is **closed**, a Play/Pause button must still be on screen. Render it pinned next to the puck, outside `ToolRing`, using the same label, `aria-pressed` and accent ring as the dock Play (`chrome.module.css:107`).
- `ToolRing.tsx:72` currently returns null while closed, and Play lives inside the ring.
- Test: with `radialOn`, ring closed, there is exactly one element labelled "Play live diagram" or "Pause live diagram".

## Group D — sheet behaviour

**res-22.** Peek is 88px (`PanelHost.tsx:8`), not 96.

**res-24. Hidden snap.** Add a `hidden` snap. Dragging down past Peek hides the sheet, and the primary bar stays. The Tools slot (res-25) and the drag handle's keyboard path bring it back to Peek. Store `hidden` in `SheetSnap` (`src/ui/store.ts`). While hidden, the sheet body gets `inert`. Test: `pickSnap` with a strong downward velocity from Peek returns `hidden`.

**res-11 and res-34. Motion.**
- Remove `ELASTIC` and `rubber()` (`PanelHost.tsx:10–31`). Clamp the drag to `[minSnap, maxSnap]`, and snap with `height 180ms ease-out`.
- Every chrome transition in `src/ui/chrome/chrome.module.css`, `src/ui/menu/menu.module.css` and `src/ui/SelectionBar.module.css` uses 150–200ms with `ease-out`, and opacity or a 4–8px translate only. `.bar` at line 25 currently uses `ease`.
- The radial bloom and the boot splash are exempt.
- Test: a CSS scan of those three files finds no duration outside 150–200ms and no `cubic-bezier` with a y value above 1 or below 0.

**res-39. Reduced motion.** Under `prefers-reduced-motion`, chrome has no transform transition at all. Change `chrome.module.css:698–706` from 120ms to `transition: opacity 120ms` only, so there is no translate.

**res-37.** When the sheet is at Full, focus is contained in it (see the hook in Group E). Esc and the handle keys already work, so keep them.

**res-40. Safe areas.** Add `env(safe-area-inset-*)` to the sheet (left, right, bottom) and to the floating bar (`chrome.module.css:41`, bottom). The bleed bar and the Export modal already have it.

## Group E — accessibility

**uiux-08, res-18, res-37. Focus trap.** Add one shared `useFocusTrap(ref, active)` hook in `src/ui/`:
- focus the first focusable element on open;
- cycle Tab and Shift+Tab inside the container;
- restore focus to the opener on close.

Use it in `ExportDialog`, `SettingsDialog`, `ShortcutsModal`, `AccountSheet`, `DocumentsSheet`, and the sheet at Full. Test the hook with a fake DOM container, the way existing tests stub DOM.

**mech-06.** Hidden chrome uses `inert`, not `aria-hidden`. After Group B the overlay is gone, so apply this to the hidden sheet body (res-24) and to any other element hidden with `aria-hidden` that still contains focusables. Check with `rg -n 'aria-hidden=\{' src/ui`.

**res-19. Pointer media.** Change UI sizing from primary `(pointer: coarse)` to `(any-pointer: coarse)` here:
- `chrome.module.css:713` and `:724`;
- `SelectionBar.module.css:207`;
- `ExportDialog.module.css:401`;
- `ports.module.css:101`;
- `PortsOverlay.tsx:53`;
- `placeSize.ts:20`.

For `input.ts:114`, `:348`, `:1746` and `textStyle.ts:44`, read each one. Switch it only if it is a size or hit-target decision, and leave gesture logic alone. Test: none of those CSS files still contains `(pointer: coarse)`.

**res-01. Hit targets: 36px fine, 44px coarse.** Keep the visual sizes, and pad each hit area up to `var(--chrome-target)` (for example, a transparent `::before` with negative inset, or `min-width`/`min-height` plus centred content). Do this for:
- `.swatch` (22px visual), `.nib`, `.seg`, `.modeBtn`, `.archSearch`, `.archClear` and `.menuItem` in `chrome.module.css`;
- the same controls in `SelectionBar.module.css`.

`RESPONSIVE.md`: "A 36px visual with a 44px hit area feels precise." Test: a CSS scan asserts that each of those selectors has a hit size of at least `var(--chrome-target)`.

## Group F — tokens and literals

**mech-08.** `88px` lives in exactly one place: `@property --chrome-bottom { initial-value }` in `src/index.css:4`.
- Delete the duplicate `--chrome-bottom: 88px` from the three theme blocks (`index.css:19, 35, 51`).
- Drop the `88px` fallback in `Minimap.module.css:4` and `StepsPanel.module.css:4`.
- In `useChrome.ts:226` and `:229`, return the computed value with no 88 literal.
- Test: `rg '\b88px\b' src` matches only `index.css:4` and `landing.css`.

**proj-05.** `archIcons.ts:289` uses `STROKE_NODE` instead of the literal `1`.

**proj-08.** Port sizes come from `portVisualPx`/`portHitPx` in `src/engine/ports.ts`. `PortsOverlay` sets them as CSS variables (`--port-dot`, `--port-hit`), and `ports.module.css` reads the variables. Delete the 9/11/34/44 literals in `ports.module.css:21–39` and `:101–116`. Test: the CSS file contains none of those literals.

**proj-26.** Draw the grid at 48 world units. Add `GRID_STEP = 48` in `src/engine/theme.ts` and use it in `render.ts:495`, keeping a coarser multiple when zoomed out. `SNAP_GRID` (8) stays for snapping. Test: the render grid step equals `GRID_STEP`.

**proj-22.** `DEFAULT_VIDEO` (`exportVideo.ts:42–50`) is 6s, `1080p`, theme background. `clampVideoSettings` still forces Free to 4s, 720p and a watermark. Test both tiers.

**res-10.** `GUIDE_COLOR` (`theme.ts:13`) becomes the accent `#6965db`. There is no second accent colour.

**uiux-02.** `.btn` radius is 8px (`chrome.module.css:76`).

**uiux-13.** The laser cursor SVG in `App.module.css:46` uses `#c0392b` (URL-encoded `%23c0392b`), not `red`.

**mech-01.** `laser.ts:16` uses `streamline: 0`.

## Group G — remaining options

**res-27.** When the Arrow tool is active, the options panel/sheet shows an **Arrow** section with route (Straight / Curve / Z), solid/dashed and heads, above the library. Reuse the values in `src/ui/radial/tool-options.ts:33–34` and the existing store setters. Extend `panelContext` and `panelContext.test.ts`.

**res-29.** At Large and XL, replace the separate "Export video" text button (`BottomBar.tsx:367`) with a small caret attached to "Export". Export opens Page, and the caret opens Video. The caret needs its own `aria-label="Export video"` and a hit target of at least 36px.

## Finish

1. Re-run every Phase 2 grep from `audit-prompt.md`, then `npx tsc --noEmit -p tsconfig.app.json`, `npm test` and `npm run build`. Paste the exact output.
2. Write `FIXES.md`. For each item id, list the `file:line` of the fix, the test name, and before/after where it is visible. List anything you could not finish as `NOT DONE` with the reason. Do not mark an item done if it lacks a test.
3. Do not commit.
