# Personal Workout & Health Tracker ("PulseLift") — Design Specification

**Date:** 2026-12-28
**Status:** Draft (pending builder check and user approval)
**Workspace:** `d:\health tracker`

---

## 1. Intent & Why

Build a **single-user, local-first personal workout and holistic health web application** running on `localhost`. The app unifies two workflows into one cohesive daily hub:

1. **Strength & Workout Tracking (inspired by Hevy's web app workflow):** structured workout logging (exercises, sets, reps, weight, RPE, set types, rest timer), reusable routines grouped in folders, a searchable exercise library with custom exercises, and per-exercise progress/PR history.
2. **Holistic Health, Sleep, Vitals & Coaching (inspired by Google Health's daily hub):** daily Today summary, sleep duration/stages/score tracking, vitals & daily metrics (resting heart rate, HRV, SpO2, body weight, steps, hydration, cardio load), and an interactive "Ask Coach" assistant grounded in the user's actual logged data.

The user asked for a personal-use app (no multi-user accounts, social feeds, billing, or trainer portals) and handed architectural choices to the assistant.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **One unified local web app** with persistent local storage in a single SQLite database file (`data/health.db`), easy to back up and export.
- **Fast, practical workout logging:** start an empty workout or launch from any saved routine; log sets with previous-session reference values, set types (`warmup`, `normal`, `dropset`, `failure`), RPE, and an active rest timer; auto-compute session volume and personal records (PRs).
- **Complete routine & exercise management:** create/edit/duplicate routines, organize routines into folders, browse and filter seeded + custom exercise templates, and inspect per-exercise history, estimated 1RM, and volume trends.
- **Google Health–style wellness tracking:** log and visualize sleep (duration, REM/Deep/Light/Awake minutes, score), daily vitals (RHR, HRV, SpO2, weight), and daily activity/habits (steps, hydration, nutrition macros, cardio load).
- **Data-grounded Health Coach:** an "Ask Coach" chat view that reads recent workouts, sleep, and vitals to surface recovery/overload insights. Works completely offline using deterministic rule-based coaching, with optional Gemini API enhancement when `GEMINI_API_KEY` is configured.
- **Data portability:** export full data as JSON and workouts/metrics as CSV; import JSON backups.

### Non-Goals
- Multi-user authentication, OAuth login (Google/Apple), public user profiles, following/followers feed, or coach/trainer client management.
- Subscription/payment integration (Paddle/Stripe).
- Live wearable hardware syncing (Pixel Watch/Fitbit/Strava OAuth) — all health/sleep/vital metrics are entered manually or imported via PulseLift JSON backups.
- CSV import (CSV is **export-only**; backup/restore uses validated JSON).
- Copying proprietary Hevy or Google Health trademarks, logos, copy, or source code.

### Anti-Goals
- **Browser-only ephemeral storage** (`localStorage`-only) where clearing browser data wipes months of workout/health history.
- **Native-addon build fragility on Windows** (e.g., requiring Visual Studio C++ build tools to compile `better-sqlite3` on Node 26).
- **Empty-state dead ends:** first run must come pre-seeded with realistic exercise templates and optional sample/starter routines so the app is immediately usable.

---

## 3. Constraints

- **Platform & Runtime:** Windows, Node.js `v26.15.0`, `npm 11.21.3`.
- **Database Engine:** Built-in Node.js `node:sqlite` (`DatabaseSync`) writing to `data/health.db` (verified working in Node `v26.15.0` with zero native compilation).
- **Original Branding:** Named **PulseLift** with original UI, icons, and copy; no third-party trademarks or scraped assets.
- **Single-User Local-First:** Runs locally on `http://localhost:3000` with no login wall blocking access.
- **Strict Type Safety & Verification:** TypeScript (`tsc --noEmit`), automated unit/API/integration tests (Node test runner or Vitest), and a clean `next build`.

---

## 4. Approaches Considered

1. **Option 1 (Chosen): Next.js (App Router) + TypeScript + Tailwind CSS + `node:sqlite`**
   - *How it works:* Single Next.js server rendering a responsive web UI (sidebar on desktop, bottom nav on mobile) backed by Next.js Route Handlers (`/api/*`) reading/writing `data/health.db` via `node:sqlite`.
   - *Trade-offs:* Requires running the local Node server (`npm run dev` / `npm start`), and slightly more API wiring than a pure SPA, in exchange for durable local SQLite persistence, clean server-side validation, and optional server-side Gemini API calls without exposing keys to the browser.
2. **Option 2: Vite + React Client-Only SPA (`IndexedDB`)**
   - *How it works:* Static frontend with browser `IndexedDB`.
   - *Trade-offs:* Zero server setup, but history lives inside browser profile storage and can be lost on profile reset/browser switch; cannot safely store an optional `GEMINI_API_KEY` server-side.
3. **Option 3: Next.js Frontend + Python FastAPI Backend**
   - *How it works:* Separate Node frontend and Python REST API server.
   - *Trade-offs:* Useful for heavy Python ML workloads, but adds two-process startup and CORS/port complexity unnecessary for a personal tracker.

**Decision:** **Option 1** is chosen because durable local file persistence, zero native-build friction via `node:sqlite`, and single-process simplicity fit a long-term personal health & workout tracker best.

---

## 5. Architecture & Core Modules

### 5.1 Navigation & Pages
Desktop uses a persistent left sidebar; mobile uses a bottom navigation bar (`Today`, `Workout`, `Routines`, `Health`, `Coach`) plus quick links to `Exercises` and `Settings`.

1. **Today (`/`) — Holistic Daily Hub**
   - Readiness & Cardio Load summary card computed from recent sleep + recent training volume/RHR/HRV.
   - Today's Rings / Progress cards: Steps vs goal, Hydration (`ml`) vs goal, Sleep last night, Active workouts this week.
   - Quick-add controls (log water +250 ml, quick vital/weight entry, "Start Workout", "Log Sleep").
   - Recent Workouts feed (cards showing workout title, duration, total volume, sets count, PR badges).

2. **Workout Logger (`/workout` & `/workout/[id]`)**
   - **Landing / Quick Start (`/workout`):** "Start Empty Workout" button, "Start from Routine" picker grouped by folder, and recent workout history list (click any past workout to view details or delete/repeat).
   - **Active Workout Session (`/workout/active` or client state persisted in `localStorage` draft + saved to SQLite on finish):**
     - Editable workout title, notes, live elapsed timer, and floating **Rest Timer** (presets `60s`, `90s`, `120s`, `180s`, `+15s`/`-15s`, pause/reset, auto-start toggle when a set is checked).
     - Add Exercise modal (search/filter by muscle group & equipment, or create a new custom exercise inline).
     - Per-exercise card renders inputs by `exercise_type`:
       - `weight_reps`: previous reference (`Prev`), set type (`W`/`1..N`/`D`/`F`), weight (`kg`/`lbs`), reps, optional RPE (`6–10`). Volume = `weight_kg * reps`; PRs = Max Weight, Best Est. 1RM (Epley), Max Set Volume.
       - `bodyweight_reps`: added weight (`0` default) + reps. PRs = Max Reps (and Max Added Weight when `> 0`).
       - `duration`: duration (`mm:ss`). PR = Longest Duration.
       - `distance_duration`: distance (`km`/`mi`, stored in `distance_meters`) + duration (`mm:ss`). PRs = Longest Distance and Best Pace.
     - **Finish Workout:** summarizes duration, total volume, total sets, and newly detected **Personal Records**, persists to SQLite, and runs transactional PR recomputation per affected exercise so `is_pr` flags stay consistent across saves and deletions.
     - **Past Workouts (`/workout/[id]`):** view full workout breakdown, **Repeat Workout** (starts a new active session prefilled with its exercises/targets), or **Delete Workout** (deletes cascade and recomputes `is_pr` for affected exercises). Post-completion inline set editing is deferred out of v1 to keep history immutable.

3. **Routines & Folders (`/routines`, `/routines/new`, `/routines/[id]`)**
   - Create, rename, and delete routine folders (e.g., *Push / Pull / Legs*, *Upper / Lower*).
   - Create, edit, duplicate, and delete routines with ordered exercises, default set counts, target reps, and rest-timer seconds per exercise.
   - One-click **"Start Workout"** from any routine pre-populates the active workout logger.

4. **Exercise Library (`/exercises`, `/exercises/[id]`)**
   - Pre-seeded with ~40+ standard strength/cardio exercises across muscle groups (`Chest`, `Back`, `Legs`, `Shoulders`, `Arms`, `Core`, `Full Body`, `Cardio`) and equipment (`Barbell`, `Dumbbell`, `Machine`, `Cable`, `Bodyweight`, `Kettlebell`, `Cardio`).
   - Create custom exercise templates (`name`, `muscle_group`, `equipment`, `exercise_type`: `weight_reps | bodyweight_reps | duration | distance_duration`, `instructions`).
   - Deleting a custom exercise: hard-deletes only if it has zero workout/routine references; otherwise marks `is_archived = 1` so existing workout history and routines keep intact names while hiding it from the active picker.
   - **Exercise Detail (`/exercises/[id]`):** Summary PRs tailored to `exercise_type` (e.g., Heaviest Weight / Best Est. 1RM / Best Session Volume for `weight_reps`; Max Reps for `bodyweight_reps`; Longest Duration / Distance / Best Pace for cardio), SVG progression chart over time, and full set-by-set history from past workouts + persistent exercise notes.

5. **Sleep (`/sleep`)**
   - Log a sleep entry: date, bedtime, wake time (auto-calculates total duration), optional stage breakdown (REM, Deep, Light, Awake minutes), sleep quality (`0–100` auto-suggested from duration vs target & stages, editable), and notes.
   - 7-day / 30-day sleep duration & score trend chart, average bedtime/wake consistency, and stage breakdown bar.

6. **Health & Vitals (`/health`)**
   - Log daily vitals & metrics: Body Weight, Resting Heart Rate (`bpm`), HRV (`ms`), SpO2 (`%`), Breathing Rate (`rpm`), Hydration (`ml`), Steps, Calories, Protein (`g`), and perceived Cardio Load / Energy (`1–10`).
   - Multi-metric trend cards and SVG line/bar charts (7D / 30D / 90D range switcher).

7. **Coach (`/coach`) — "Ask Coach"**
   - Interactive chat interface + proactive insight cards at the top (e.g., *"Sleep averaged 6.1h over the last 3 days — consider moderating heavy lower-body volume today"* or *"Bench Press estimated 1RM is up 5% over 4 weeks"*).
   - **Architecture:** Backend `POST /api/coach` assembles a compact, structured context summary of the last 14 days of workouts, sleep, vitals, and goals from SQLite.
     - If `process.env.GEMINI_API_KEY` is configured on the server (e.g., in `.env.local`), calls Gemini API (`generateContent` via `fetch` to official endpoint) with the grounded personal summary.
     - Otherwise (default zero-config mode), runs a deterministic **Local Rule-Based Coach Engine** that answers questions about recovery, readiness, sleep impact, workout volume, progressive overload, and weekly consistency using the user's real SQLite metrics.

8. **Settings & Data (`/settings`)**
   - Unit preferences (`weight_unit`: `kg` | `lbs`; `distance_unit`: `km` | `mi`), daily targets (steps, hydration ml, sleep hours, weekly workout target, calories/protein).
   - Read-only Gemini Coach status indicator (`Gemini Active via GEMINI_API_KEY` vs `Local Rule-Based Mode` with `.env.local` instructions—no API keys are stored in SQLite or exposed to the client).
   - **Export JSON** (full database dump), **Export Workouts CSV**, **Export Health/Sleep CSV**.
   - **Import JSON** with two explicit modes: **Full Restore** (transactional wipe-and-replace after schema validation, default) and **Merge** (upsert records by UUID primary key, upsert `daily_health_logs` by `date` keeping newer `updated_at`, and optionally keep current `user_settings`).

---

## 6. Database Schema (`data/health.db`, `node:sqlite`)

All entity tables use **UUID (`TEXT PRIMARY KEY`)** so records are portable across backups. All timestamps stored as ISO-8601 UTC strings; dates for daily metrics/sleep stored as `YYYY-MM-DD`. Foreign keys enabled (`PRAGMA foreign_keys = ON;`) and WAL mode (`PRAGMA journal_mode = WAL;`).

- `user_settings` (`id` INTEGER PK=1, `weight_unit` `'kg'|'lbs'`, `distance_unit` `'km'|'mi'`, `daily_step_goal`, `daily_water_ml_goal`, `sleep_hours_goal`, `weekly_workout_goal`, `daily_calorie_goal`, `daily_protein_goal`, `updated_at`)
- `exercise_templates` (`id` TEXT PK, `name`, `muscle_group`, `equipment`, `exercise_type`, `instructions`, `notes`, `is_custom`, `is_archived`, `created_at`)
- `routine_folders` (`id` TEXT PK, `name`, `sort_order`, `created_at`)
- `routines` (`id` TEXT PK, `folder_id` TEXT FK nullable, `name`, `notes`, `sort_order`, `created_at`, `updated_at`)
- `routine_exercises` (`id` TEXT PK, `routine_id` TEXT FK cascade, `exercise_id` TEXT FK, `sort_order`, `rest_seconds`, `target_sets`, `target_reps`, `target_weight_kg`, `notes`)
- `workouts` (`id` TEXT PK, `routine_id` TEXT FK nullable, `title`, `notes`, `started_at`, `ended_at`, `duration_seconds`, `total_volume_kg`, `created_at`)
- `workout_exercises` (`id` TEXT PK, `workout_id` TEXT FK cascade, `exercise_id` TEXT FK, `sort_order`, `notes`)
- `workout_sets` (`id` TEXT PK, `workout_exercise_id` TEXT FK cascade, `set_order`, `set_type` `'warmup'|'normal'|'dropset'|'failure'`, `weight_kg`, `reps`, `duration_seconds`, `distance_meters`, `rpe`, `is_completed`, `is_pr`)
- `sleep_logs` (`id` TEXT PK, `date`, `bedtime`, `wake_time`, `duration_minutes`, `rem_minutes`, `deep_minutes`, `light_minutes`, `awake_minutes`, `score`, `notes`, `created_at`)
- `daily_health_logs` (`id` TEXT PK, `date` UNIQUE, `weight_kg`, `resting_hr`, `hrv_ms`, `spo2_pct`, `breathing_rate`, `steps`, `water_ml`, `calories`, `protein_g`, `cardio_load`, `energy_score`, `notes`, `updated_at`)
- `coach_messages` (`id` TEXT PK, `role` `'user'|'assistant'`, `content`, `mode` `'local'|'gemini'`, `created_at`)

---

## 7. Design Calls Settled During Review

- **JSON Import & UUIDs:** All tables use UUID text primary keys; JSON import supports both **Full Restore** (default transactional replace) and **Merge** (upsert by UUID, and by `date` for `daily_health_logs`).
- **CSV Export-Only:** CSV is supported for workout & health exports; backup/restore imports use validated JSON only.
- **API Key Hygiene:** `GEMINI_API_KEY` is read strictly from `process.env.GEMINI_API_KEY` (`.env.local`) so no secrets live in SQLite or JSON backups.
- **Exercise Types & Units:** `user_settings` includes `distance_unit` (`km`/`mi`); logger inputs, charts, and PR rules adapt cleanly across `weight_reps`, `bodyweight_reps`, `duration`, and `distance_duration`.
- **History & PR Consistency:** Completed workouts support View, Repeat, and Delete (no inline post-workout editing in v1); saving or deleting a workout recomputes `is_pr` across affected exercises in a transaction, and referenced exercises archive (`is_archived = 1`) instead of breaking foreign keys.

---

## 8. What's Left to the Builder

- Exact visual design system (dark-mode-first high-contrast fitness aesthetic with crisp typography and clean custom SVG charts, keeping dependencies lean).
- Exact seed catalog of ~40+ exercises and 3 starter routines (Push, Pull, Legs) inserted idempotently on first DB initialization.
- Exact calculation formulas for Readiness Score (`0–100`) and Sleep Score (`0–100`) with clear unit tests.
- Active workout draft persistence in `localStorage` so accidental page refreshes during a workout do not lose unsubmitted sets.
