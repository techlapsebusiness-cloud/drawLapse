# Spec compliance audit — Claude Code CLI

Run this in a **fresh** Claude Code session at the repo root. Not in the session that wrote the code, and not in Cursor — an agent grading its own work reports success for things it half-did.

```bash
cd ~/path/to/infinite-canvas
mkdir -p docs/specs && cp ~/Downloads/*-prompt.md ~/Downloads/*-plan.md docs/specs/
claude
# then paste everything below
```

---

You are auditing whether this repository actually implements the specs in `docs/specs/`. You did not write this code. Your job is to find where it diverges from spec, not to validate it.

## The contract

**A verdict without a `file:line` citation is not a verdict.** This applies to PASS as much as to FAIL — "it's there" with no line number means you did not look.

Specific rules:

- Never trust comments, commit messages, variable names, README claims, or any chat log. Only code that executes.
- A constant being *declared* is not a check passing. Verify it is *used* at every call site, and that no hardcoded literal shadows it elsewhere.
- A file existing is not a behaviour existing.
- If the spec is ambiguous on a point, mark it `UNCLEAR` and quote the ambiguous spec line. Do not pick a reading and grade against it.
- If a check cannot be settled by reading code — "does the arrow re-route at frame rate during a drag" — mark it `RUNTIME` and write the manual step. Do not guess a verdict.
- Do not soften. No "mostly", "largely", "appears to". A partial implementation is `PARTIAL` with the missing half named.
- Report items that pass. A report listing only failures tells me nothing about coverage.

## Phase 1 — build the checklist

Read every file in `docs/specs/`. Extract checks from, in this order:

1. **Every bullet under "Reject".** These are written as falsifiable negatives and are the highest-signal checks in the specs. Each becomes one check.
2. **Every numbered step under "Build order".**
3. **Every row of any token or value table** — `150 × 56`, `r7`, `22px` stub, `8px` grid, `1px / 1.6px / 2.4px` strokes, `4px` accent, `34px / 44px` hit targets, `0.18px` sample threshold, `0.82` baseline quantile, spring `420/26/1`.
4. **Every row of any "Verification" table**, marked `RUNTIME` unless code settles it.

Assign each check a stable id: `<spec-file-stem>-<nn>`. Keep ids stable across runs so reports diff cleanly.

## Phase 2 — mechanical checks

Run these before reading any implementation. They cannot be argued with.

**Must return zero hits** (outside `docs/`, tests, and any migration shim the spec explicitly permits):

```bash
rg -n --hidden -g '!docs' -g '!node_modules' \
  -e '\broughjs\b' -e '\brough\.' -e 'roughness' -e 'bowing' -e '\bseed\b' \
  -e 'Excalifont' -e 'Virgil' \
  -e 'streamline' -e 'stabilis' -e 'stabiliz' \
  -e 'recogniseShape' -e 'recognizeShape' -e 'detectShape' -e 'snapToShape' \
  -e 'hachure' -e 'crossHatch'
```

**Must return hits:**

```bash
rg -n 'pointer:\s*coarse'                 # target sizing keyed on input, not width
rg -n 'getCoalescedEvents'                # every pen sample reaching the stroke
rg -n 'getPredictedEvents'                # predicted tip
rg -n 'pointercancel'                     # stroke cancellation handled
rg -n '\binert\b'                         # not aria-hidden, for the hidden bottom bar
rg -n -- '--chrome-bottom'                # the computed property, not a literal
```

**Suspicious literals** — each hit needs justifying against a token:

```bash
rg -n '\b88px\b|\b88\b.*bottom'           # the old hardcoded chrome threshold
rg -n 'draggable\s*=\s*["{]'              # HTML5 DnD does not fire on touch at all
rg -n 'aria-hidden' -g '*bar*' -g '*toolbar*'
rg -n 'localStorage|sessionStorage'       # unavailable where artifacts run
```

**Build and type integrity:**

```bash
npx tsc --noEmit 2>&1 | tail -40
npm run build 2>&1 | tail -40
npm test 2>&1 | tail -60     # if tests exist; if none, that is itself a finding
rg -n '@ts-ignore|@ts-expect-error|eslint-disable' --stats
```

Record each command's exact output. A grep that was supposed to return zero and returned four is a `FAIL` with those four lines quoted — not a note.

## Phase 3 — the three failure shapes

Cursor fails in three recognisable ways. Look for each deliberately.

**Silently skipped.** It implemented 8 of 11 items and reported success. This is the most common failure and the hardest to notice, because nothing in the code is wrong — something is simply absent. Your enumerated checklist is what catches it: an item with no implementing code is `MISSING`, and it must appear in the report rather than going unmentioned.

**Implemented differently.** The behaviour exists but not as specced, usually in a way that defeats the point. Look specifically for:
- Port visual size and hit target being one value instead of two
- Node kind coded by background fill instead of the 4px accent bar
- Connector endpoints storing coordinates instead of component ids
- Both connector sides pinned on creation instead of target side automatic
- Re-route on pointerup instead of during the drag
- Clamping by ring radius instead of puck radius
- Smoothing applied during input rather than after pen-up
- Target size branching on `max-width` rather than `pointer: coarse`

**Half-deleted.** A removal spec where the call sites went but the model field, serializer, or persisted data did not. For every deletion check, verify all five: the dependency in `package.json`, the import, the call sites, the type/model field, and the serializer plus any IndexedDB migration.

## Phase 4 — output

Write two files. Do not print the table to the terminal as well.

### `AUDIT.md`

Begin with:

```
# Spec audit — <ISO date> — <git rev-parse --short HEAD>

PASS <n>  FAIL <n>  PARTIAL <n>  MISSING <n>  UNCLEAR <n>  RUNTIME <n>

Specs read: <list>
Build: <pass|fail>   Typecheck: <n errors>   Tests: <n pass / n fail / none>
```

Then one table per spec file, most severe first within each:

| id | Check | Verdict | Evidence | Deviation |
|---|---|---|---|---|
| pro-03 | roughjs removed from serializer | FAIL | `src/engine/serialize.ts:142` | `seed` still written to every shape record; persisted documents keep it |

`Deviation` is empty for PASS. For everything else it states what the code does instead, in one line, concretely. Not "not implemented correctly".

Then:

```
## Blocking
Items that make a later build-order step impossible or that corrupt stored data.

## Runtime checks still required
One line each, as a step I can perform on device.

## Unclear spec
Each with the quoted spec line and the two readings.
```

### `AUDIT.json`

```json
[{ "id": "pro-03", "spec": "pro-rebuild-plan.md", "check": "...",
   "verdict": "FAIL", "evidence": ["src/engine/serialize.ts:142"],
   "deviation": "...", "severity": "blocking" }]
```

Severity is one of `blocking`, `major`, `minor`. Blocking means a later step cannot proceed, or stored data is being corrupted.

## Scope

Default is the whole repo. To audit one batch instead:

```
Audit only what changed in <git range>, plus anything those changes should have
touched and did not. Report untouched spec items as OUT-OF-SCOPE, not PASS.
```

That last clause matters — an unchanged item is not a passing item.

---

# The loop

```
1.  Cursor implements a build-order step.
2.  Fresh Claude CLI session → this prompt → AUDIT.md + AUDIT.json.
3.  Send me AUDIT.md. I write the correction prompt from the actual findings.
4.  Cursor applies it.
5.  Re-run the audit. Diff AUDIT.json against the previous run.
```

Step 5 is the one people skip. Diffing the JSON catches the case where a fix resolved its own check and broke two others.

**Convert every confirmed FAIL into a test as part of its fix.** The audit is a one-off instrument; a test is permanent. The mechanical greps in Phase 2 belong in CI as a lint rule, and the numeric tokens belong in unit tests that assert the constant is the one actually used. Anything found twice should have been a test the first time.

If `npm test` reports no tests exist, that is the first finding, and it outranks everything else in the report.
