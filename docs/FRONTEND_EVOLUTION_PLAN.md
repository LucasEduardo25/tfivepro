# TFIVE PRO — Frontend Evolution Plan

**Branch:** `refactor/frontend-performance-2026-11`  
**Base:** `main`  
**Status:** Active implementation on isolated branch; automated quality gates green through the latest validated commit  
**Production policy:** No direct changes to `main`, no production deploys, and no Supabase schema, data, RLS, or migration changes in this workstream.

## Goals

1. Improve perceived and measured frontend performance.
2. Reduce unnecessary React renders and global state coupling.
3. Improve maintainability through feature-oriented boundaries.
4. Preserve every existing workflow, local recovery path, Supabase persistence behavior, and user record.

## Baseline observations

- `src/App.tsx` statically imports all major feature views. Route/tab-level lazy loading is not currently used.
- `src/context/AppContext.tsx` is a large provider (approximately 93 KB) that owns multiple domains and exposes a broad context value.
- The live-workout timer updates `activeWorkouts` on a one-second interval and persists active-workout state from that update path. This may cause avoidable work and renders; inspect exact effects and consumers before changing it.
- `package.json` provides `build` and `lint` scripts. There is no general-purpose unit/component test script or test-runner configuration in the inspected package manifest. Existing `test:stage2` is a specific validation script, not a substitute for frontend regression tests.
- The current production deployment is on `main`. All work here must remain isolated until reviewed and explicitly merged.
- `package.json` and the committed `package-lock.json` are out of sync: the manifest declares `@musclemap/react`, `@musclemap/core`, and `@musclemap/assets`, which are absent from the lockfile; the lockfile also contains `firebase`, which is not declared in the manifest. GitHub Actions confirmed that `npm ci` stops on this mismatch before lint/build/tests can run.

## Non-negotiable invariants

- Do not modify Supabase tables, policies, triggers, functions, migrations, credentials, or production data as part of frontend refactoring.
- Do not delete, reset, reseed, or rewrite existing student, exercise, routine, template, session, assessment, schedule, photo, financial, proposal, or training-cycle records.
- Preserve repository interfaces and cloud-first persistence semantics unless a separately reviewed change proves compatibility.
- Preserve offline/safe-mode behavior, IndexedDB recovery, backup/export/import, and PWA update behavior.
- Preserve live workout correctness: elapsed time, pause/resume, rest timer, set logging, finish/cancel, and recovery after refresh/reopen.
- Keep the current UI behavior and navigation unless a change is explicitly covered by acceptance tests.
- No change reaches `main` or production without review of the branch diff, passing checks, and explicit approval.

## Proposed sequence

### Phase 0 — Baseline and safety net (first implementation phase)

**Progress (2026-11-30):**

- Added `.github/workflows/frontend-quality.yml` on this branch. It is configured to run locked installation, TypeScript validation, production build, frontend regression tests, the existing Stage 2 validation, and bundle-size reporting. It does not access Supabase or production credentials.
- Added `npm run test:frontend` using the existing `tsx` development dependency and Node's built-in test runner; no new package dependency was introduced.
- Added seven focused tests for live-workout authority invariants: missing student ID, active student acceptance, archived student rejection, completed/cancelled session rejection, `endTime` finalization, in-progress session acceptance, and empty session ID rejection.
- First Actions run failed at `npm ci` because of the manifest/lockfile mismatch described above. Lint, build, and test steps were therefore skipped. No application code or data was changed.

**Current blocker:** regenerate and review `package-lock.json` from the actual `package.json` on this branch, then rerun CI. Do not silently bypass `npm ci` or remove dependencies to make the pipeline green.

- Record the current build and TypeScript check results.
- Inspect the full timer lifecycle and every consumer of `activeWorkouts`.
- Add a lightweight frontend test harness only after checking existing scripts/configuration and avoiding dependency churn where possible.
- Add regression tests for pure timer calculations, pause/resume, set recording, and template normalization/repository identifier resolution.
- Document manual smoke tests for authentication, initial loading, safe mode, template CRUD, student CRUD, session logging, backup/restore, and offline recovery.
- Capture bundle output and browser profiling baseline (cold load, tab switch, live workout timer).

**Exit criteria:** baseline checks recorded; core invariants have test coverage or explicit manual verification steps; no application behavior changed.

### Phase 1 — Isolate live-workout ticking

**Progress (2026-11-30):**
- Extracted elapsed/rest time calculations into `src/services/liveWorkoutTimerService.ts`, with regression tests for timestamp calculations, pause/resume, invalid timestamps, and rest countdown.
- Removed the one-second `setActiveWorkouts` loop from the global AppContext. The display clock now runs locally through `useActiveWorkoutClock` in the live-workout and active-workout summary surfaces.
- Rest-completion audio is scheduled from the absolute rest target timestamp and does not require global state updates. Extending rest now derives the actual remaining time from the target timestamp rather than a potentially stale display counter.
- Finishing a workout calculates the final duration from authoritative timestamps, including pause time.
- This removes per-second IndexedDB writes and Supabase synchronization from the clock path, and prevents the global AppContext from rerendering every second solely for the timer.

- Separate high-frequency clock display updates from persistent workout data.
- Derive elapsed time from stable timestamps rather than using global application state as a one-second clock.
- Persist only meaningful workout transitions and recorded set changes, with recovery behavior tested.
- Keep the timer UI accurate after backgrounding, tab suspension, refresh, and pause/resume.

**Exit criteria:** timer and workout regression tests pass; no lost or duplicated sets; unrelated screens do not rerender every second in React Profiler.

### Phase 2 — Reduce provider coupling

- Inventory context consumers and group state/actions by domain.
- Introduce focused providers/hooks incrementally (live workout, students, schedule, training data, finance/proposals) without changing repository contracts.
- Stabilize provider values and callbacks where useful; avoid blanket memoization without profiler evidence.
- Keep compatibility adapters during migration so existing feature screens can be moved one at a time.

**Exit criteria:** same user workflows and data behavior; measured reduction in unrelated renders; TypeScript and build checks pass.

### Phase 3 — Lazy-load feature screens and heavy utilities

**Progress (2026-11-30):**
- Added `React.lazy` / `Suspense` boundaries for all primary tab views and post-workout/presentation modals.
- Deferred report PDF generation and workout story generation until the user opens those tools.
- The production build passes. The generated output still reports large chunks (StudentProfileView ~717 KB, WorkoutStoryModal ~671 KB, and a generic `index-*.js` chunk ~746 KB before gzip). The screen/story chunks are loaded on demand. The generic index chunk needs dependency attribution before we can classify it as initial payload or choose a safe split.
- Do not claim a measured startup improvement until a browser cold-load comparison is captured.

- Use `React.lazy` and `Suspense` for tab-level feature boundaries.
- Split especially heavy feature dependencies (PDF/export, OCR/Tesseract, Intelligence, visualization) behind the relevant user action or feature boundary.
- Provide consistent loading and error fallbacks.
- Verify PWA/offline caching and deep links still work with generated chunks.

**Exit criteria:** smaller initial JS payload or faster measured startup; all tabs load correctly; no chunk failures during offline/refresh scenarios.

### Phase 4 — Feature-oriented structure and UI consistency

- Move code in small, reviewable batches into `features/<domain>`.
- Keep shared primitives in `components/ui`, cross-cutting hooks in `hooks`, and data access in existing repositories/services.
- Consolidate design tokens and reduce global CSS overrides only after visual regression checks.
- Avoid large file moves mixed with behavior changes.

**Exit criteria:** no broken imports or workflows; accessible, consistent loading/error/empty states; build and regression checks pass.

## Required checks for every implementation PR

1. `npm run lint`
2. `npm run build`
3. Relevant automated tests (timer, state transitions, normalization, repository contracts).
4. Manual smoke tests in a Netlify Deploy Preview, never production first.
5. Confirm no database migrations, Supabase policy changes, or production data writes are included.
6. Review bundle-size and React Profiler comparisons against the baseline.
7. Verify no secrets, environment values, or user data entered the diff or test fixtures.

## Current implementation status (2026-12-02)

- The branch contains the complete UI redesign, live-workout timer isolation, regression tests, and a frontend quality workflow.
- The lockfile is synchronized with the manifest; no new dependency was introduced for the test harness.
- Earlier CI execution validated `npm ci`, `npm run lint`, `npm run build`, `npm run test:frontend`, and `npm run test:stage2`, but a fresh run against the current head commit is still required before merge.
- Netlify Deploy Preview now uses the production TFIVE Supabase project so it displays the principal student records. This is a live-data preview: edits made from the preview can affect production records. Staging remains separate and untouched.
- No Supabase schema, policies, migrations, or production records were changed by this frontend work.
- No browser-authenticated smoke test on the current preview, Lighthouse run, or React Profiler capture has been completed. These remain required before production publication.
- Phase 2 (context/domain separation) and remaining bundle analysis are still open; do not describe the branch as fully performance-optimized until those items are measured.

## Manual regression checklist

- [ ] Login and logout
- [ ] Cold startup and loading/error recovery
- [ ] Safe mode and offline connectivity banner
- [ ] Student create/edit/archive/delete behavior
- [ ] Exercise bank search and selection
- [ ] Routine create/edit and template create/edit/duplicate/archive/delete
- [ ] Template persists after hard refresh and loads with exercises/sets/reps/load intact
- [ ] Start workout, log/edit/delete sets, rest timer, pause/resume, finish/cancel
- [ ] Refresh/reopen while workout is active; verify recovery and elapsed time
- [ ] Session history and student progress
- [ ] Assessments, functional tests, photos and evolution reports
- [ ] Schedule, recurring appointments, pause/resume and copy week
- [ ] Finance, proposals and training cycles
- [ ] Backup export, import and restore
- [ ] PWA install/update and offline reload

## Rollback

Each phase must be a separate, reviewable commit or small PR. If a regression appears, revert the phase commit on this branch; do not attempt to repair by resetting or modifying production data. Keep `main` as the known-good production baseline until the complete change set is approved.
