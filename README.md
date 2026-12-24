> **Independent Nimi adaptation** of [wger-project/wger](https://github.com/wger-project/wger)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# wger — Nimi App Adaptation

Local-first strength training workout planner, interactive gym session logger, offline exercise library, and body metrics tracker adapted from [wger-project/wger](https://github.com/wger-project/wger) for Nimi (`managed-web` + `web`).

- **Upstream Repository**: https://github.com/wger-project/wger
- **Upstream Baseline Commit**: `44761f1` (`2.8.0-dev.6`)
- **License**: GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`, see `LICENSE`)
- **Nimi App ID**: `io.github.nimiplatform.wger` (`public_slug: wger`, port `4455`)

## Highlights

- **Workout Routines & Live Gym Session**: Multi-day splits (Push/Pull/Legs, Upper/Lower, Full Body 3×5) with kg/lb unit toggle, interactive set check-off, built-in Rest Timer countdown, live Epley 1RM estimation, automatic PR badges, total session volume, impression rating, and workout history.
- **Offline Exercise Library**: 48 curated strength & mobility exercises across 6 muscle groups and 6 equipment types with form cues, all-time PR stats, and custom exercise creation.
- **Body Metrics & Progress Charts**: 30-day body weight SVG trend chart, weekly training volume SVG bar chart, 30-day muscle-group balance summary, measurements log, and JSON backup/restore.
- **On-Demand AI Strength Coach (`trainer` slot)**: Routine Builder with 1-click Save Routine and Volume & PR Progression/Deload Advisor inside an on-demand drawer (`<nimi-model-pill slot-id="trainer" />`).
- **Cross-App Integration (`io.github.nimiplatform.wger.fitness.v1`)**: Passively exposes read-only `fitness.list_recent_workouts` via `scope.client.integration`.

## Development Commands

```bash
pnpm install
pnpm run sync
pnpm run dev:web
pnpm run test:app
pnpm run build
pnpm run build:web
pnpm run check
pnpm run pack
```
