# PulseLift Personal Workout & Health Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build PulseLift, a single-user local-first personal workout and holistic health web application unifying Hevy-style strength/routine tracking with Google Health–style sleep, vitals, readiness, and grounded coaching.

**Architecture:** Next.js App Router full-stack TypeScript application using Node.js built-in `node:sqlite` (`DatabaseSync`) writing to `data/health.db` (configurable via `PULSE_DB_PATH` for isolated tests). Server Route Handlers under `src/app/api/*` validate inputs, compute PRs/readiness/sleep scores, and serve JSON/CSV exports; client components render a dark-mode-first responsive UI with custom SVG charts and `localStorage` draft persistence for active workouts.

**Tech Stack:** Next.js (App Router), React, TypeScript, Tailwind CSS, Node.js `v26.15.0` (`node:sqlite`, `node:test`), Vitest (for fast TS unit/integration tests).

**Spec:** `docs/superpowers/specs/2026-12-28-personal-health-workout-tracker-design.md`

## Global Constraints

- Platform: Windows, Node.js `v26.15.0`, `npm 11.21.3`.
- Database: Built-in `node:sqlite` (`DatabaseSync`) writing to `data/health.db` with `PRAGMA foreign_keys = ON;` and `PRAGMA journal_mode = WAL;`; no native-compiled SQLite addons (`better-sqlite3`).
- Original branding: **PulseLift** only; zero third-party trademarks, logos, or scraped assets.
- Single-user local-first: runs on `http://localhost:3000` with no login wall.
- Primary keys: UUID `TEXT PRIMARY KEY` on all entity tables (`user_settings` singleton `id = 1`).
- API key hygiene: `GEMINI_API_KEY` read strictly from `process.env.GEMINI_API_KEY` on the server; never stored in SQLite, exported in JSON backups, or exposed to the client.
- Verification: `npx tsc --noEmit`, automated test suite, and `npm run build` must all pass.

## Review Focus

- **Sleep cross-midnight & zero/partial stages:** Bedtime `23:30` to wake time `06:45` must compute `435` minutes (not negative), and null/0 REM/Deep/Light minutes must fall back gracefully in Sleep Score without `NaN`.
- **Workout deletion & historical PR integrity:** Deleting an earlier workout that held a PR must recompute `workout_sets.is_pr` so the next-best remaining set becomes the PR.
- **Archived exercises in historical workouts & routines:** Archiving a custom exercise (`is_archived = 1`) must hide it from the active exercise picker while keeping its name intact in existing routines and past workout views.
- **JSON import validation & conflict handling:** Malformed JSON or broken FK references must fail before mutating `health.db` (atomic transaction rollback), and Merge mode must upsert `daily_health_logs` by `date` keeping the newer `updated_at`.
- **CSV export formula/comma escaping:** Workout or health notes containing commas, quotes, newlines, or leading `=`, `+`, `-`, `@` characters must be safely quoted/escaped in CSV exports.

---

### Task 1: Project Scaffolding & Test Harness Setup

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example`, `src/app/globals.css`, `src/app/layout.tsx`
- Test: `tests/smoke.test.ts`

**Interfaces:**
- Produces: Next.js App Router skeleton, Tailwind CSS theme tokens, `npm test` (`vitest run`), `npm run build`, `npx tsc --noEmit`.

- [ ] **Step 1: Initialize git repo and scaffold Next.js + TypeScript + Tailwind + Vitest config files**
  Create `package.json` with `next`, `react`, `react-dom`, `lucide-react` (icons), and devDependencies `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/postcss`, `vitest`. Include scripts `dev`, `build`, `start`, `lint`, `test` (`vitest run`), `typecheck` (`tsc --noEmit`). Configure `tsconfig.json` with `@/* -> ./src/*`, `strict: true`, and `vitest.config.ts` with `environment: 'node'` and `@` alias.
- [ ] **Step 2: Install dependencies**
  Run: `npm install`
  Expected: `node_modules` installed cleanly with exit code 0 and zero native build errors.
- [ ] **Step 3: Write smoke test verifying `node:sqlite` and TypeScript alias resolution**
  In `tests/smoke.test.ts`, assert `DatabaseSync` from `node:sqlite` executes in-memory queries.
- [ ] **Step 4: Run smoke test & typecheck**
  Run: `npm test; npx tsc --noEmit`
  Expected: `tests/smoke.test.ts` PASS and `tsc` exits 0.
- [ ] **Step 5: Commit**
  `git init; git add .; git commit -m "chore: scaffold Next.js TypeScript Tailwind and Vitest"`

---

### Task 2: Domain Types, Unit Math, Readiness & Sleep Score Engines

**Files:**
- Create: `src/lib/types.ts`, `src/lib/units.ts`
- Test: `tests/units.test.ts`

**Interfaces:**
- Consumes: none.
- Produces (`src/lib/types.ts`): `WeightUnit`, `DistanceUnit`, `ExerciseType`, `SetType`, `UserSettings`, `ExerciseTemplate`, `RoutineFolder`, `Routine`, `RoutineExercise`, `Workout`, `WorkoutExercise`, `WorkoutSet`, `SleepLog`, `DailyHealthLog`, `CoachMessage`, `DashboardSummary`, `BackupPayload`.
- Produces (`src/lib/units.ts`):
  - `kgToLbs(kg: number): number` / `lbsToKg(lbs: number): number`
  - `metersToDisplayDistance(meters: number, unit: DistanceUnit): number` / `displayDistanceToMeters(val: number, unit: DistanceUnit): number`
  - `computeEpley1RM(weightKg: number, reps: number): number`
  - `computeSetVolumeKg(exerciseType: ExerciseType, set: Pick<WorkoutSet, 'set_type' | 'weight_kg' | 'reps' | 'is_completed'>): number`
  - `computeSleepDurationMinutes(bedtimeHHMM: string, wakeTimeHHMM: string): number`
  - `computeSleepScore(input: { durationMinutes: number; targetHours: number; remMinutes?: number | null; deepMinutes?: number | null; awakeMinutes?: number | null }): number`
  - `computeReadinessScore(input: { latestSleepScore?: number | null; avgSleepMinutes3d?: number | null; targetSleepHours: number; latestRhr?: number | null; baselineRhr?: number | null; latestHrv?: number | null; baselineHrv?: number | null; recentHardWorkouts3d: number }): { score: number; label: 'Peak' | 'Ready' | 'Moderate' | 'Recover'; factors: string[] }`

- [ ] **Step 1: Write failing unit tests in `tests/units.test.ts`**
  Cover `kgToLbs`/`lbsToKg` round-trip, `computeEpley1RM` (`100kg x 5 = 116.67`, `100kg x 1 = 100`, `<=0 = 0`), warmup sets excluded from `computeSetVolumeKg`, cross-midnight `computeSleepDurationMinutes('23:30', '06:45') === 435`, partial/null stage `computeSleepScore` clamping to `0..100`, and `computeReadinessScore` returning `'Recover'` when sleep is low and load is high.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/units.test.ts`
  Expected: FAIL (modules not found).
- [ ] **Step 3: Implement `src/lib/types.ts` and `src/lib/units.ts`**
  Keep conversion factors exact (`1 kg = 2.2046226218 lbs`, `1 mi = 1609.344 m`), clamp scores cleanly to `[0, 100]`, and guard division by zero.
- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run tests/units.test.ts; npx tsc --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add src/lib/types.ts src/lib/units.ts tests/units.test.ts; git commit -m "feat: add domain types, unit conversions, sleep and readiness calculators"`

---

### Task 3: SQLite Database Layer, Idempotent Seed, and PR Engine

**Files:**
- Create: `src/lib/db.ts`, `src/lib/seed.ts`, `src/lib/pr.ts`
- Test: `tests/db-pr.test.ts`

**Interfaces:**
- Consumes: `src/lib/types.ts`, `src/lib/units.ts`.
- Produces (`src/lib/db.ts`):
  - `getDb(): DatabaseSync` (reads `process.env.PULSE_DB_PATH || path.join(process.cwd(), 'data', 'health.db')`, ensures parent dir exists, sets `WAL` + `foreign_keys = ON`, runs schema DDL + idempotent seed once per DB path)
  - `resetDbForTests(dbPath?: string): void`
  - `withTransaction<T>(db: DatabaseSync, fn: () => T): T`
- Produces (`src/lib/seed.ts`):
  - `seedDatabaseIfEmpty(db: DatabaseSync): void` (inserts default `user_settings`, ~44 exercises across all 8 muscle groups and all 4 `exercise_type` values, 1 starter folder *"Strength Split"*, and 3 starter routines: *Push Day*, *Pull Day*, *Leg Day*).
- Produces (`src/lib/pr.ts`):
  - `recomputeExercisePRs(db: DatabaseSync, exerciseIds: string[]): void`
  - `getPreviousExerciseSets(db: DatabaseSync, exerciseId: string, excludeWorkoutId?: string): Array<{ set_order: number; weight_kg: number | null; reps: number | null; duration_seconds: number | null; distance_meters: number | null }>`
  - `getExerciseStatsAndHistory(db: DatabaseSync, exerciseId: string): { prs: Record<string, number | null>; series: Array<{ date: string; maxWeightKg: number | null; est1RmKg: number | null; volumeKg: number; maxReps: number | null; maxDurationSec: number | null; maxDistanceMeters: number | null }>; history: Array<...> }`

- [ ] **Step 1: Write failing tests in `tests/db-pr.test.ts`**
  Using a temp DB path (`os.tmpdir()`), verify:
  - `seedDatabaseIfEmpty` is idempotent (calling twice keeps exact seeded counts).
  - Saving two workouts for Bench Press marks the higher weight/1RM set as `is_pr = 1`; deleting the heavier workout recomputes `is_pr = 1` onto the earlier workout's best set.
  - `bodyweight_reps`, `duration`, and `distance_duration` PRs compute `maxReps`, `maxDurationSec`, and `maxDistanceMeters`/`bestPaceSecPerKm` accurately.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/db-pr.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement `src/lib/db.ts`, `src/lib/seed.ts`, and `src/lib/pr.ts`**
  Create all 11 tables from Spec Section 6, ensure warmup sets are excluded from PRs and volume, and make `recomputeExercisePRs` deterministic inside transactions.
- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run tests/db-pr.test.ts; npx tsc --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add src/lib/db.ts src/lib/seed.ts src/lib/pr.ts tests/db-pr.test.ts; git commit -m "feat: add node:sqlite database schema, seed data, and PR engine"`

---

### Task 4: Backup (JSON Restore/Merge, CSV Export) & Grounded Coach Engine

**Files:**
- Create: `src/lib/backup.ts`, `src/lib/coach.ts`
- Test: `tests/backup.test.ts`, `tests/coach.test.ts`

**Interfaces:**
- Consumes: `src/lib/db.ts`, `src/lib/pr.ts`, `src/lib/types.ts`, `src/lib/units.ts`.
- Produces (`src/lib/backup.ts`):
  - `exportJsonBackup(db: DatabaseSync): BackupPayload`
  - `exportWorkoutsCsv(db: DatabaseSync, weightUnit: WeightUnit, distanceUnit: DistanceUnit): string`
  - `exportHealthCsv(db: DatabaseSync, weightUnit: WeightUnit): string`
  - `importJsonBackup(db: DatabaseSync, payload: unknown, options: { mode: 'restore' | 'merge'; preserveSettings?: boolean }): { importedCounts: Record<string, number> }`
- Produces (`src/lib/coach.ts`):
  - `buildCoachContext(db: DatabaseSync): CoachContext`
  - `generateProactiveInsights(ctx: CoachContext): Array<{ id: string; level: 'info' | 'positive' | 'caution'; title: string; detail: string }>`
  - `replyAsCoach(db: DatabaseSync, prompt: string): Promise<{ content: string; mode: 'local' | 'gemini' }>`

- [ ] **Step 1: Write failing tests in `tests/backup.test.ts` and `tests/coach.test.ts`**
  - `backup.test.ts`: validate malformed JSON fails without modifying DB; Full Restore replaces data cleanly; Merge upserts `daily_health_logs` by `date` keeping newer `updated_at` and leaves unrelated workouts intact; CSV quoting escapes `,`, `"`, `\n`, and neutralizes formula prefixes (`=`, `+`, `-`, `@`).
  - `coach.test.ts`: with no `GEMINI_API_KEY`, `replyAsCoach` returns `mode: 'local'` citing actual sleep/workout numbers from SQLite; `generateProactiveInsights` flags low sleep or highlights strength progression.
- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/backup.test.ts tests/coach.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement `src/lib/backup.ts` and `src/lib/coach.ts`**
  Validate backup payload structure before opening write transaction; recompute PRs after restore/merge; implement Gemini REST `generateContent` call (guarded by `process.env.GEMINI_API_KEY` with safe timeout and clean local fallback on network/API errors).
- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run tests/backup.test.ts tests/coach.test.ts; npx tsc --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add src/lib/backup.ts src/lib/coach.ts tests/backup.test.ts tests/coach.test.ts; git commit -m "feat: add JSON/CSV backup engine and local+Gemini health coach"`

---

### Task 5: REST API Route Handlers & Integration Tests

**Files:**
- Create:
  - `src/lib/repositories.ts` (shared DB query/mutation helpers for routes & server components so logic isn't duplicated)
  - `src/app/api/dashboard/route.ts`
  - `src/app/api/exercises/route.ts`, `src/app/api/exercises/[id]/route.ts`
  - `src/app/api/routines/route.ts`, `src/app/api/routines/folders/route.ts`, `src/app/api/routines/[id]/route.ts`
  - `src/app/api/workouts/route.ts`, `src/app/api/workouts/[id]/route.ts`
  - `src/app/api/sleep/route.ts`, `src/app/api/health/route.ts`
  - `src/app/api/coach/route.ts`, `src/app/api/settings/route.ts`
  - `src/app/api/export/route.ts`, `src/app/api/import/route.ts`
- Test: `tests/api-routes.test.ts`

**Interfaces:**
- Consumes: `src/lib/db.ts`, `src/lib/pr.ts`, `src/lib/backup.ts`, `src/lib/coach.ts`, `src/lib/units.ts`.
- Produces: Clean JSON HTTP endpoints returning `200`/`201` on success and structured `400`/`404` JSON `{ error: string }` on validation/not-found errors.

- [ ] **Step 1: Write failing API integration tests in `tests/api-routes.test.ts`**
  Invoke route handler functions directly with `Request` objects against an isolated temp SQLite DB:
  - Create custom exercise -> verify in `GET /api/exercises` -> delete custom exercise with no history (hard delete) vs custom exercise with workout history (sets `is_archived = 1`).
  - Create folder + routine -> duplicate routine -> log workout from routine -> verify PR detected & dashboard counts updated -> delete workout & verify PR recomputed.
  - Upsert daily health log (`PUT /api/health`) and sleep log (`POST /api/sleep`), verify `GET /api/dashboard` reflects readiness & rings.
  - Verify `GET /api/settings` never leaks `GEMINI_API_KEY` value (returns boolean `geminiConfigured`).
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/api-routes.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement `src/lib/repositories.ts` and all Route Handlers**
  Validate request payloads explicitly with clear `400` responses; keep handlers thin by delegating SQL logic to `src/lib/repositories.ts`.
- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run tests/api-routes.test.ts; npx tsc --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add src/lib/repositories.ts src/app/api tests/api-routes.test.ts; git commit -m "feat: add API repositories and Next.js route handlers"`

---

### Task 6: UI Design System, AppShell, SVG Charts & Today Hub

**Files:**
- Modify: `src/app/globals.css`, `src/app/layout.tsx`
- Create: `src/components/AppShell.tsx`, `src/components/SvgCharts.tsx`, `src/components/TodayHub.tsx`
- Create/Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `GET /api/dashboard`, `PUT /api/health`, `src/lib/types.ts`, `src/lib/units.ts`.
- Produces: High-contrast dark-mode-first layout (`#090D16` background, `#111827` cards, emerald/cyan/amber accents), responsive desktop sidebar + mobile bottom nav, reusable `ProgressRing`, `TrendLineChart`, and `StageBar` SVG components, and interactive `TodayHub`.

- [ ] **Step 1: Update `globals.css`, `layout.tsx`, and build `AppShell.tsx` + `SvgCharts.tsx`**
  Include crisp progress rings (steps, hydration, sleep, weekly workouts), responsive SVG line/area chart with hover tooltips, and stacked sleep-stage bar.
- [ ] **Step 2: Build `TodayHub.tsx` and wire `src/app/page.tsx`**
  Show Readiness Score card + contributing factors, Today's Rings, Quick Actions (`+250 ml Water`, `Quick Weight/RHR`, `Start Workout`, `Log Sleep`), Proactive Coach insight preview, and Recent Workouts feed.
- [ ] **Step 3: Verify typecheck and build**
  Run: `npx tsc --noEmit; npm run build`
  Expected: PASS with zero errors.
- [ ] **Step 4: Commit**
  `git add src/app/globals.css src/app/layout.tsx src/app/page.tsx src/components/AppShell.tsx src/components/SvgCharts.tsx src/components/TodayHub.tsx; git commit -m "feat: add PulseLift shell, SVG charts, and Today dashboard"`

---

### Task 7: Hevy-Style Workout Logger, Routines & Exercise Library UI

**Files:**
- Create:
  - `src/components/WorkoutHub.tsx`, `src/components/WorkoutLogger.tsx`, `src/components/WorkoutDetailView.tsx`
  - `src/components/RoutinesManager.tsx`, `src/components/RoutineEditor.tsx`
  - `src/components/ExerciseLibrary.tsx`, `src/components/ExerciseDetailView.tsx`
  - `src/app/workout/page.tsx`, `src/app/workout/active/page.tsx`, `src/app/workout/[id]/page.tsx`
  - `src/app/routines/page.tsx`, `src/app/routines/new/page.tsx`, `src/app/routines/[id]/page.tsx`
  - `src/app/exercises/page.tsx`, `src/app/exercises/[id]/page.tsx`

**Interfaces:**
- Consumes: `/api/workouts`, `/api/workouts/[id]`, `/api/routines`, `/api/routines/[id]`, `/api/routines/folders`, `/api/exercises`, `/api/exercises/[id]`, `/api/settings`.
- Produces: Complete workout logging flow (`localStorage` draft key `pulselift_active_workout_v1`, live duration clock, floating rest countdown timer with presets + auto-start on set completion, per-`exercise_type` inputs, previous-session reference hints, PR celebration summary), routine folder/template management, and searchable exercise library + progression charts.

- [ ] **Step 1: Implement `ExerciseLibrary.tsx`, `ExerciseDetailView.tsx`, and `/exercises` routes**
  Include muscle-group & equipment filters, inline custom exercise modal, archive/delete confirmation, PR cards, SVG progression chart, and editable exercise notes.
- [ ] **Step 2: Implement `RoutinesManager.tsx`, `RoutineEditor.tsx`, and `/routines` routes**
  Include folder creation/rename/delete, drag-free up/down exercise reordering, default sets/reps/rest seconds, duplicate routine, and "Start Workout" link (`/workout/active?routineId=...`).
- [ ] **Step 3: Implement `WorkoutHub.tsx`, `WorkoutLogger.tsx`, `WorkoutDetailView.tsx`, and `/workout` routes**
  Include `localStorage` draft recovery banner, Repeat Workout action (`/workout/active?repeatWorkoutId=...`), Delete Workout with confirmation, and Finish Workout summary modal highlighting any new PR sets.
- [ ] **Step 4: Verify typecheck and build**
  Run: `npx tsc --noEmit; npm run build`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add src/components/Workout*.tsx src/components/Routine*.tsx src/components/Exercise*.tsx src/app/workout src/app/routines src/app/exercises; git commit -m "feat: add workout logger, routines, and exercise library UI"`

---

### Task 8: Google Health–Style Sleep, Vitals, Coach & Settings UI + Full E2E Verification

**Files:**
- Create:
  - `src/components/SleepTracker.tsx`, `src/components/HealthVitals.tsx`, `src/components/CoachChat.tsx`, `src/components/SettingsPanel.tsx`
  - `src/app/sleep/page.tsx`, `src/app/health/page.tsx`, `src/app/coach/page.tsx`, `src/app/settings/page.tsx`

**Interfaces:**
- Consumes: `/api/sleep`, `/api/health`, `/api/coach`, `/api/settings`, `/api/export`, `/api/import`.
- Produces: Sleep logger + stage bars + 7D/30D trends, Vitals/Daily Metrics logger + 7D/30D/90D charts, Ask Coach interactive chat with prompt chips, and Settings/Backup/Restore UI.

- [ ] **Step 1: Implement `SleepTracker.tsx` and `src/app/sleep/page.tsx`**
  Bedtime/wake time inputs auto-compute duration & suggested score; optional REM/Deep/Light/Awake inputs; 7D/30D chart and sleep history table with delete.
- [ ] **Step 2: Implement `HealthVitals.tsx` and `src/app/health/page.tsx`**
  Log/update daily weight, RHR, HRV, SpO2, breathing rate, steps, water, calories, protein, cardio load, energy; `7D`/`30D`/`90D` range selector and multi-metric SVG trend cards.
- [ ] **Step 3: Implement `CoachChat.tsx` and `SettingsPanel.tsx` + `/coach` and `/settings` pages**
  Include quick prompt chips ("How is my recovery today?", "Am I progressing on bench press?", "How is my sleep affecting workouts?"), Gemini/Local badge, unit/goal settings, JSON/CSV download links, and JSON Restore vs Merge import form.
- [ ] **Step 4: Run full verification suite & live smoke check**
  Run: `npm test; npx tsc --noEmit; npm run build`
  Also start the production server briefly or verify key pages return HTTP 200 and zero console/build errors.
- [ ] **Step 5: Commit**
  `git add src/components/SleepTracker.tsx src/components/HealthVitals.tsx src/components/CoachChat.tsx src/components/SettingsPanel.tsx src/app/sleep src/app/health src/app/coach src/app/settings; git commit -m "feat: add sleep, vitals, coach, and settings pages"`
