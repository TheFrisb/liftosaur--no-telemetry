# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Liftosaur is a weightlifting tracker built around **Liftoscript**, a custom DSL for describing
workout programs and their progression logic.

One TypeScript/React codebase ships three ways:

- **Native iOS/Android** — bare React Native 0.84 (Fabric / New Architecture), bundled by Metro
- **Web app** — the same components through `react-native-web`, bundled by webpack
- **Server-rendered pages** — the same components rendered in Node inside a Lambda (marketing
  pages, program previews, shared workout records)

Note: `README.md` and `llms/architecture.md` still describe the old Preact PWA with thin native
WebView wrappers. That is historical — trust the code, not those two docs. `llms/liftoscript*.md`
and `llms/program_design.md` are current and authoritative for the language itself.

## Commands

```bash
npm start              # web dev server (webpack) — https://<main>.liftosaur.com:<port>/app
npm run start:server   # local API server (devserver.ts, hot reload) — needed for anything auth/sync
npm run rn:start       # Metro bundler
npm run ios            # build + run iOS simulator
npm run android        # build + run Android emulator

npm run check          # tsc --noEmit (app + scripts + tests)
npm run check:lambda   # tsc for the lambda tsconfig
npm run lint           # eslint --fix

npm test               # mocha, all of test/*.test.ts
npm run onetest test/parser.test.ts          # single test file
npm run onetest test/parser.test.ts -g "..."  # single test by name
npm run playwright     # E2E (tests/*.spec.ts) — requires `npm start` running

npm run build          # full production build
npm run build:lambda   # build the backend bundle
npm run start:lambda   # local Lambda via SAM (needs build:lambda first)
```

One-time online prerequisite for the Android build:

```bash
npm run assets:offline   # downloads ~730 exercise images, compresses them, generates the require() map
```

`assets/exerciseImages/` and everything in `src/generated/` are gitignored, so a fresh clone cannot
run `npm run check` or build an APK until this has run once with network. `npm run build:android-apk`
chains it automatically.

Codegen you must re-run after editing the corresponding source:

```bash
npm run build:theme      # after tailwind.semantic.json  → generated CSS + tailwind.semantic.generated.json
npm run grammar:planner  # after src/pages/planner/plannerExercise.grammar
npm run grammar:liftohistory  # after src/liftohistory/liftohistory.grammar
npm run build:markdown   # after llms/*.md or liftoscript.grammar → src/generated/*
npm run build:programs   # after programs/builtin/*.md
npm run build:exercises  # after the exercise catalog
```

`src/liftoscript.ts` is also lezer-generated (from the root `liftoscript.grammar`) but has no npm
script — run `lezer-generator` by hand if you change that grammar.

### Local domains and ports

Hosts and ports are **not** hardcoded — they come from `localdomain.js` (gitignored, seeded from
`localdomain.default.js`). Defaults: web `local.liftosaur.com:8080`, API `local-api...:3000`,
streaming `local-streaming-api...:3001`, Metro `8081`. Every git worktree gets its own set so
several checkouts can run at once; `scripts/metro-port.sh` and `src/localdomain.ts` read from it.
Always derive the URL from `localdomain.js` rather than assuming port 8080/8081.

## Architecture

### Dual-target rendering

Components are written against **React Native primitives** — `View`, `Pressable`, `Text` — with
Tailwind class names via **uniwind** (`className="..."`, not NativeWind, not web CSS). Wrappers in
`src/components/primitives/` (`text.tsx`, `pressable.tsx`, `svg.tsx`, `select.tsx`, …) exist because
RN and web need different implementations of the same primitive.

Platform splitting is by **file extension**, not runtime branching: `foo.native.tsx` is picked up by
Metro, `foo.tsx` by webpack and by Node/SSR. There are ~90 such pairs. When you add a `.native.tsx`
you must keep the plain `.tsx` compiling for web and SSR.

Three resolution layers make this work, and they must stay in sync when you add a native-only dep:

- `metro.config.js` — `withUniwindConfig`, blocks nested worktrees from the haste map
- `webpack.config.js` — rewrites `react-native` → `react-native-web`, stubs native-only modules
- `register-rn-web.js` — the same rewrites for Node (`ts-node`, mocha tests, Lambda SSR), plus
  stubs for gesture-handler/reanimated

Native functionality is exposed via TurboModule specs in `src/specs/` (timer, share, watch, live
activity, OTA updater, …), implemented in `ios/` and `android/`, wired through `codegenConfig` in
`package.json`.

### State

One global `IState` (`src/models/state.ts`), a Redux-like reducer (`src/ducks/reducer.ts`), and
thunks (`src/ducks/thunks.ts`). Nearly all mutations go through **lens-shmens** lenses rather than
action types:

```ts
updateState(dispatch, lb<IState>().p("storage").p("settings").p("units").record("lb"));
```

Lenses give structural sharing, and each recording carries a `desc` string, so the mutation that
caused a bug is visible in logs. Components read state through `react-tracked`
(`src/navigation/TrackedStateContext.tsx`) so only components touching a changed subtree re-render;
use `untrack()` before passing tracked objects to non-React code.

Deliberate design point: **put everything in the global state**. Loading another user's state JSON
must be enough to reproduce their bug. Only truly ephemeral UI state (an open tooltip) stays local.

### Storage, sync, and migrations

`state.storage` is the user-owned, synced document (programs, history, settings). Around it:

- `src/migrations/migrations.ts` — timestamp-keyed migrations run on load. Adding a field that old
  clients won't have means adding a migration; `storage.version` is the latest migration key.
- `src/models/versionTracker.ts` — per-field version stamps used to merge concurrent edits from
  multiple devices rather than last-write-wins.
- `src/utils/sync.ts` + the server's `storageDao` — the actual sync exchange; the server compares
  `originalId` to detect a stale client.

Changing the storage shape without touching migrations *and* thinking about the merge path is the
most common way to break existing users.

### Liftoscript: two grammars, two evaluators

This trips people up — they are different languages at different levels:

1. **Program text** (the markdown-ish week/day/exercise format users edit).
   `src/pages/planner/plannerExercise.grammar` → generated `plannerExerciseParser.ts` →
   `plannerExerciseEvaluator.ts`.
2. **Liftoscript expressions** (the JS-like code inside `progress:` / `update:` blocks).
   Root `liftoscript.grammar` → generated `src/liftoscript.ts` → `src/parser.ts` (`ScriptRunner`)
   → `src/liftoscriptEvaluator.ts`.

Both use Lezer for parsing; the evaluators are hand-written.

Program text is the **source of truth**; the runtime `IProgram` is derived from it
(`src/models/programToPlanner.ts` goes the other way for legacy/UI paths). After the per-exercise
evaluation, `src/pages/planner/plannerEvaluator.ts` runs a long post-processing chain — filling
repeats, resolving `...reuse` references for sets/descriptions/progress/update, detecting reuse
cycles, validating exercise names. Most "the program computed the wrong thing" bugs live in that
chain, not in the parser.

Programs deliberately know nothing about the user's equipment or 1RMs; those are applied at
execution time from settings, which is why sharing a program is just sharing immutable text.

### Backend

The entire server is **one Lambda**. `lambda/index.ts` (~4k lines) is a `yatro` router mapping
endpoints to handlers; `lambda/dao/*` wraps DynamoDB tables; `lambda/utils/di.ts` is the injection
point that tests stub. Also in there: `lambda/mcp/` (an MCP server exposing the user's programs and
history), `lambda/updates/` (Expo-protocol OTA manifests for shipping JS bundles without a store
release), and `lambda/api/v1.ts` (the public API). Infrastructure is CDK in
`liftosaur-cdk/liftosaur-cdk.ts`.

SSR pages under `lambda/*.tsx` render the same `src/` components in Node — this is why web
components must not assume a browser at import time.

## Code conventions

Enforced by ESLint (`npm run lint`) — worth knowing before you write:

- **No namespaces or static-only classes.** Exports are flat functions prefixed with their former
  namespace: `DateUtils_format`, `Weight_build`, `PlannerEvaluator_fillRepeats`,
  `Progress_getEntryId`. There are ~1400 of these; match the pattern. `codemods/transform.ts` is the
  ts-morph codemod that performed the conversion.
- **Interfaces and type aliases must be `I`-prefixed PascalCase** (`IState`, `IProgramExercise`).
- **Explicit return types** on all declared functions (expressions are exempt).
- **No `any`**, no `var`, `prefer-const`, explicit member accessibility on classes.
- Prettier: 120 columns, 2 spaces, es5 trailing commas.

Bundle size is a real constraint on the web build — prefer writing the thing to pulling a library.

For React Native specifics — virtualization rules, FlatList tuning, HTML→RN primitive mapping,
shadows, animations — use the `react-native` skill rather than guessing.

## Testing and verification

- **Unit/integration**: mocha + chai in `test/` (62 files). Covers the parser, evaluators,
  migrations, sync, importers, and Lambda handlers. Node runs through `register-rn-web.js`, so RN
  imports resolve to `react-native-web`.
- **E2E**: Playwright in `tests/` (34 specs), driving the web build on Mobile Safari emulation.
  Selectors resolve against `data-testid` (the same `testID` prop that becomes `AXUniqueId` on
  native). Note `npm run testgen` still passes the stale `--test-id-attribute data-cy`.
- **Manual QA on the simulator**: use the `test-app` skill. It covers the `ios-simulator` MCP
  (target by `testID`, never pixel-guess), `scripts/dump-rn-state.js` for reading live global state,
  and seeding data via the `liftosaur-local` MCP.
- **Visual check on web**: Playwright MCP against `https://<main>.liftosaur.com:<port>/app` — get
  the host/port from `localdomain.js`, use `browser_snapshot` for refs, then click/type by ref.

Liftoscript changes need thorough tests. It is the core of the app and a regression silently
corrupts users' programs.

## Skills

Prefer these over improvising; several encode non-obvious multi-step procedures:

`worktree` (isolated checkout with its own ports/domains/simulator) · `test-app` · `react-native` ·
`liftoscript` (writing programs in `programs/builtin/`) · `lezer-grammar` · `add-exercise` ·
`add-page` (SSR page + routing + hydration) · `debug-user` · `debug-rollbar` / `fix-rollbar` ·
`archdoc` · `kb` · `writing-style` (user-facing prose).

## Comments

NEVER add comments unless they explain WHY something non-obvious is done. Comments that describe
WHAT the code does are forbidden — the code itself should be readable.

DO NOT add comments for:

- Function/method descriptions (use clear naming instead)
- Variable explanations
- Type annotations
- "What this does" explanations
- TODOs unless explicitly requested

The ONLY acceptable comments explain:

- Non-obvious business logic reasoning
- Workarounds for external bugs/limitations
- Safety-critical warnings

If you find yourself wanting to add a comment, first try to make the code clearer instead. Assume
the reader knows the programming language.

BAD (describes what):

```typescript
// Check if user is subscribed
if (user.subscription?.active) {
```

GOOD (explains why):

```typescript
// Stripe webhook can be delayed, so we also check local cache
if (user.subscription?.active || cachedSubscription) {
```

The existing codebase follows this well — `metro.config.js` and `plannerEvaluator.ts` have good
examples of comments that earn their place.

## Git commits

Do NOT add "Co-Authored-By: Claude ..." (or any other AI attribution) lines to commit messages.

## Knowledge base

The project knowledge base lives in `lambda/scripts/memory/`, indexed by
`lambda/scripts/memory/INDEX.md`. It is currently empty in this checkout — the `/kb` skill creates
the files. When you discover important architectural decisions, non-obvious bug root causes, new
subsystems, or significant product features, use `/kb` to capture them. Architecture walkthroughs
generated by `/archdoc` go to `lambda/scripts/archdocs/`.
