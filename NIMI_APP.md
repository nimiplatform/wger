# wger — Native Workout & Nutrition Companion

Connect directly to **wger.de** (`https://wger.de`) or your self-hosted **wger Workout Manager** server over the official **wger REST API v2** (`/api/v2/routine/`, `/api/v2/workoutsession/`, `/api/v2/workoutlog/`, `/api/v2/exerciseinfo/`, `/api/v2/weightentry/`, `/api/v2/nutritionplan/`) to browse live routines, exercises, workout sessions, weight logs, and nutrition plans, log real sets and body weight entries with server persistence, and consult the privacy-first **AI Workout & Nutrition Coach**.

## What you can do today

- **Authenticated wger REST API v2 Connection**: Connect with `https://wger.de` or your self-hosted wger server URL and your API Key (`Authorization: Token <key>`). The Electron main-process proxy verifies connectivity against `GET /api/v2/userprofile/` and injects the Token header strictly for your allowlisted origin.
- **Browse Live Routines, Sessions, Exercises, Weight Logs & Nutrition Plans**: Query `/api/v2/routine/`, `/api/v2/workoutsession/`, `/api/v2/workoutlog/`, `/api/v2/exerciseinfo/`, `/api/v2/weightentry/`, `/api/v2/nutritionplan/`, and unit metadata directly from your wger server with zero local mock seeding.
- **Log Real Workout Sets & Body Weight Entries**: Persist new workout set logs (`POST /api/v2/workoutlog/`) and body weight measurements (`POST /api/v2/weightentry/`) directly to your wger server through explicit user confirmation enforced by the main-process proxy.
- **Health-Privacy AI Workout & Nutrition Coach (`local_only` Default)**: Defaults to Nimi's `local_trainer` slot (`local_only: true`, `allowed_routes: [local]`) so sensitive workout, body weight, and nutrition data stays strictly on-device. You may optionally switch to the `trainer` slot after reviewing the in-product health data disclosure. The coach is strictly advisory (not medical advice) and never mutates your wger records automatically.

## Companion scope vs. full upstream server

- This Nimi app is a **lightweight native REST API v2 companion**, not a bundled Django, PostgreSQL, Redis, or Celery wger server. Exercise submissions, ingredient database imports, gym member administration, email reminders, and progress photo galleries remain hosted on `wger.de` or your self-hosted wger server.
- Startup is strictly disconnected — zero fake starter routines, exercises, or weight logs are seeded locally.

## Setup and sign-in

- No Nimi sign-in is required to connect to `wger.de` or your self-hosted wger server and log sets or body weight.
- Connecting to Nimi PC is requested only on demand when invoking the **AI Workout & Nutrition Coach**.

## Sensitive health data, credentials, and privacy

- **API Token Protection**: Your wger API Token is encrypted with Electron `safeStorage` inside the Nimi Host profile (`wger-companion/connection.json`, atomic `0600` writes) and injected solely by the origin-allowlisted main-process proxy. When OS encryption is unavailable, the token stays in session-only memory and is never written in plaintext.
- **Fail-Closed Health Data Isolation**: Workout logs, body weight measurements, and nutrition plans are held strictly in memory rather than unencrypted browser `localStorage`. On disconnect, Nimi sign-out, access revocation (`snapshot.revoked`), or account switch (`view.viewKey` change), in-flight requests and AI streams abort immediately and all credentials and in-memory health data are wiped.

## Limits and help

- Destructive deletions (`DELETE`) are blocked by the companion proxy by default; delete routines or logs permanently in your wger web UI.
- Adapted under the AGPL-3.0-or-later license from [wger-project/wger](https://github.com/wger-project/wger). Report Nimi companion issues on the [Nimi issue tracker](https://github.com/nimiplatform/nimi/issues).
