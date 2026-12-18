import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NimiLocalAppTextTurnEvent } from '@nimiplatform/sdk/app';
import { App } from '../../App';
import { WGER_STORAGE_KEY } from '../../wger/storage';
import { setRequireRuntimeOverride } from '../runtime';

describe('wger Nimi App end-to-end UI & transient disconnect safety', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setRequireRuntimeOverride(null);
    document.body.querySelectorAll('nimi-shell').forEach((el) => el.remove());
  });

  afterEach(() => {
    setRequireRuntimeOverride(null);
    document.body.querySelectorAll('nimi-shell').forEach((el) => el.remove());
  });

  it('opens immediately offline with zero intrusive Nimi chrome and mounts nimi-model-pill only inside AI Coach drawer', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText('Training & Workout Planner')).toBeInTheDocument();
    // No permanent Nimi model pill in header or landing view
    expect(document.querySelector('nimi-model-pill')).toBeNull();
    expect(screen.queryByTestId('ai-coach-drawer')).toBeNull();

    // Open AI Strength Coach on demand
    await user.click(screen.getByTestId('open-ai-coach-btn'));
    expect(screen.getByTestId('ai-coach-drawer')).toBeInTheDocument();
    const pill = document.querySelector('nimi-model-pill');
    expect(pill).not.toBeNull();
    expect(pill?.getAttribute('slot-id')).toBe('trainer');

    await user.click(screen.getByTestId('ai-coach-close-btn'));
    expect(document.querySelector('nimi-model-pill')).toBeNull();
  });

  it('runs a live gym session with kg/lb toggle, set check-off, Rest Timer, PR badge, total volume, and saves to history', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Start Push day from PPL routine
    await user.click(screen.getByTestId('start-day-btn-day-ppl-push'));
    expect(screen.getByTestId('active-session-view')).toBeInTheDocument();

    // Set a new PR weight on Barbell Bench Press set 1 (100 kg x 6 => Epley 1RM 120 kg > historical 104.5 kg)
    const weightInput = screen.getByTestId('set-weight-input-ex-barbell-bench-press-0');
    await user.clear(weightInput);
    await user.type(weightInput, '100');

    const repsInput = screen.getByTestId('set-reps-input-ex-barbell-bench-press-0');
    await user.clear(repsInput);
    await user.type(repsInput, '6');

    // Check off set -> triggers Rest Timer countdown + PR badge + live volume 600 kg
    await user.click(screen.getByTestId('set-check-btn-ex-barbell-bench-press-0'));

    expect(screen.getByTestId('set-pr-badge-ex-barbell-bench-press-0')).toBeInTheDocument();
    expect(screen.getByTestId('session-pr-count')).toHaveTextContent('1');
    expect(screen.getByTestId('session-total-volume')).toHaveTextContent('600 kg');
    // Bench Press default rest is 150s => 02:30
    expect(screen.getByTestId('rest-timer-display')).toHaveTextContent('02:30');

    // Toggle global unit to lb -> total volume updates cleanly
    await user.click(screen.getByTestId('unit-toggle-lb'));
    expect(screen.getByTestId('session-total-volume')).toHaveTextContent('1,323 lb');
    await user.click(screen.getByTestId('unit-toggle-kg'));

    // Finish & Save Workout -> persists to history
    await user.click(screen.getByTestId('finish-workout-btn'));
    expect(screen.queryByTestId('active-session-view')).toBeNull();

    await user.click(screen.getByTestId('workouts-subtab-history'));
    expect(screen.getByTestId('session-history-list')).toBeInTheDocument();
    const persisted = JSON.parse(window.localStorage.getItem(WGER_STORAGE_KEY) || '{}') as {
      sessions?: Array<{ totalVolumeKg: number; prCount: number }>;
    };
    expect(persisted.sessions?.[0]?.totalVolumeKg).toBe(600);
    expect(persisted.sessions?.[0]?.prCount).toBe(1);
  });

  it('filters the 48-exercise catalog, adds a custom exercise, and logs body metrics with SVG charts', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Exercise Library
    await user.click(screen.getByTestId('nav-tab-exercises'));
    expect(screen.getByTestId('exercise-count-label')).toHaveTextContent('of 48');

    await user.click(screen.getByTestId('filter-muscle-Legs'));
    await user.click(screen.getByTestId('filter-equipment-Kettlebell'));
    expect(screen.getByText('Kettlebell Goblet Squat')).toBeInTheDocument();

    // Add Custom Exercise
    await user.click(screen.getByTestId('open-custom-exercise-btn'));
    await user.type(screen.getByTestId('custom-exercise-name-input'), 'Landmine Viking Press');
    await user.click(screen.getByTestId('custom-exercise-submit-btn'));

    await user.click(screen.getByTestId('filter-muscle-All'));
    await user.click(screen.getByTestId('filter-equipment-All'));
    expect(screen.getByTestId('exercise-count-label')).toHaveTextContent('of 49');
    expect(screen.getByText('Landmine Viking Press')).toBeInTheDocument();

    // Progress & Body Charts
    await user.click(screen.getByTestId('nav-tab-progress'));
    expect(screen.getByTestId('chart-body-weight').querySelector('svg')).not.toBeNull();
    expect(screen.getByTestId('chart-weekly-volume').querySelector('svg')).not.toBeNull();
    expect(screen.getByTestId('chart-muscle-balance')).toBeInTheDocument();
    expect(screen.getByTestId('pr-board-list')).toBeInTheDocument();

    // Log new body weight & waist
    const weightField = screen.getByTestId('metric-weight-input');
    await user.clear(weightField);
    await user.type(weightField, '77.8');
    await user.type(screen.getByTestId('metric-waist-input'), '82.5');
    await user.click(screen.getByTestId('metric-log-submit-btn'));

    expect(screen.getByTestId('body-metrics-table')).toHaveTextContent('77.8 kg');
    expect(screen.getByTestId('body-metrics-table')).toHaveTextContent('82.5 cm');
  });

  it('generates an AI routine inside AI Coach and saves it in one click', async () => {
    const user = userEvent.setup();
    const payload = JSON.stringify({
      name: 'AI 4-Day Hypertrophy Engine',
      description: 'Structured progressive hypertrophy plan.',
      daysPerWeek: 4,
      progressionRule: 'Add 2.5 kg at top of rep range.',
      days: [
        {
          name: 'Upper Push Focus',
          focus: 'Chest & Shoulders',
          exercises: [
            { name: 'Incline Dumbbell Press', sets: 4, reps: '8-10', targetWeight: 32, restSec: 120 },
          ],
        },
      ],
    });

    const ctrl = new AbortController();
    setRequireRuntimeOverride(async () => ({
      ok: true,
      scope: {
        signal: ctrl.signal,
        client: {
          ai: {
            text: {
              streamTurn: vi.fn(async () => ({
                cancel: vi.fn(async () => undefined),
                async *[Symbol.asyncIterator](): AsyncIterator<NimiLocalAppTextTurnEvent> {
                  yield { type: 'delta', text: payload } as NimiLocalAppTextTurnEvent;
                  yield { type: 'completed' } as NimiLocalAppTextTurnEvent;
                },
              })),
            },
          },
        },
      } as never,
    }));

    render(<App />);
    await user.click(screen.getByTestId('open-ai-coach-btn'));
    await user.click(screen.getByTestId('ai-generate-routine-btn'));

    await waitFor(() =>
      expect(screen.getByTestId('ai-save-routine-btn')).toBeInTheDocument(),
    );
    await user.click(screen.getByTestId('ai-save-routine-btn'));
    await user.click(screen.getByTestId('ai-coach-close-btn'));

    expect(screen.getByText('AI 4-Day Hypertrophy Engine')).toBeInTheDocument();
  });

  it('preserves active gym session and local workouts on transient nimi:scope-change({ scope: null, retained: true })', async () => {
    const user = userEvent.setup();
    const shellEl = document.createElement('nimi-shell') as unknown as HTMLElement & {
      scope: unknown;
      openCenter: ReturnType<typeof vi.fn>;
    };
    shellEl.scope = null;
    shellEl.openCenter = vi.fn();
    document.body.prepend(shellEl);

    render(<App />);

    // Start live workout session and check off set 1
    await user.click(screen.getByTestId('start-day-btn-day-ppl-push'));
    await user.click(screen.getByTestId('set-check-btn-ex-barbell-bench-press-0'));
    const volumeBefore = screen.getByTestId('session-total-volume').textContent;

    // Dispatch transient disconnect event from <nimi-shell>
    shellEl.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );

    // Active workout session, volume, and local storage remain completely intact!
    expect(screen.getByTestId('active-session-view')).toBeInTheDocument();
    expect(screen.getByTestId('session-total-volume')).toHaveTextContent(volumeBefore!);
    expect(shellEl.openCenter).not.toHaveBeenCalled();

    const stored = JSON.parse(window.localStorage.getItem(WGER_STORAGE_KEY) || '{}') as {
      activeSession?: { exercises: unknown[] } | null;
      sessions?: unknown[];
    };
    expect(stored.activeSession).not.toBeNull();
    expect((stored.sessions ?? []).length).toBeGreaterThanOrEqual(14);
  });
});
