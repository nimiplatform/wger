# wger — Strength Training Workout Planner & Body Metrics

wger is a local-first strength training planner, interactive gym session logger, offline exercise encyclopedia, and body metrics tracker. Plan multi-day training splits, log sets and weights with automatic Epley 1RM and Personal Record detection, run an integrated rest timer between sets, and review 30-day body weight, weekly volume, and muscle-group balance charts.

## First Steps

1. **Start a workout immediately** — wger opens offline with ready-to-use split routines (**Push / Pull / Legs**, **Upper / Lower Strength**, and **Full Body 3×5 Foundation**) plus realistic 30-day workout and body-weight history. No sign-in is required to create routines, run sessions, browse exercises, or log measurements.
2. **Log sets in Live Gym Session mode** — Choose any routine day and click **Start Workout** (or start an empty freestyle session). Switch seamlessly between **kg** and **lb**, enter weight and reps, check off completed sets to trigger the built-in **Rest Timer** countdown, and watch automatic **1RM (Epley)** calculations, **PR badges**, and **Total Session Volume** update live.
3. **Explore & expand the Exercise Library** — Search 48 offline strength and mobility exercises filtered by muscle group (**Chest**, **Back**, **Shoulders**, **Legs**, **Arms**, **Core**) and equipment (**Barbell**, **Dumbbell**, **Bodyweight**, **Cable**, **Kettlebell**, **Machine**), inspect form cues and all-time PRs, or create your own **Custom Exercises**.
4. **Track Body Weight, Measurements & Progress** — Log body weight, body fat percentage, and tape measurements (waist, chest, biceps, thighs) over time and inspect SVG trend charts for 30-day body weight, weekly training tonnage, and 30-day muscle-group set balance.

## Optional AI Strength Coach & Routine Builder (Nimi Runtime)

Open **AI Coach** from the top navigation whenever you want on-demand AI coaching routed through your connected Nimi PC (`trainer` slot):

- **AI Routine Builder** — Pick your training goal, weekly schedule, and available equipment to generate a structured progressive-overload split routine and save it directly into your Routine list with one click.
- **Volume & PR Progression Coach** — Analyzes your recent workout sessions, weekly volume trend, muscle-group balance, and top compound PRs to recommend concrete progression targets or a structured deload week.

If Nimi is not connected or the `trainer` model slot is not configured yet, clicking an AI coaching action opens Nimi Center to guide setup without clearing or modifying your local workout data.

## Cross-App Fitness Integration

When connected to Nimi Runtime, wger passively registers the local partner service `io.github.nimiplatform.wger.fitness.v1` (**wger · Strength & Workout Log**) so permitted Nimi Apps (such as nutrition trackers or daily planners) can read recent workout sessions, volume, duration, and estimated calories burned via `fitness.list_recent_workouts`.

Permissions are managed in Nimi Home, and wger unregisters automatically whenever your Nimi session disconnects or is revoked.

## Data & Privacy

- All routines, active workout drafts, logged workout sessions, custom exercises, body weight entries, and measurements are stored locally in your browser's `localStorage` on this device.
- Export or restore a complete JSON backup at any time from **Progress & Body → Backup & Restore**.
- Only the training profile, equipment constraints, or recent workout metrics you explicitly submit inside **AI Coach** are sent to your configured Nimi Runtime model.

## Limitations

- This local-first Nimi App runs entirely client-side without requiring a Django server, PostgreSQL database, or external cloud account.
- Nutrition food diaries, gym member management, and photo progress galleries from upstream wger are not included in this streamlined strength-focused edition.
- AI coaching suggestions are informational fitness guidance and do not replace professional medical or physiotherapy advice.

## Help & Upstream Project

- wger Nimi adaptation & issue tracker: https://github.com/nimiplatform/wger/issues
- Upstream wger project (AGPL-3.0-or-later): https://github.com/wger-project/wger
- Upstream wger documentation: https://wger.readthedocs.io
