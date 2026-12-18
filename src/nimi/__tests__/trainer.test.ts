import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NimiLocalAppTextTurnEvent } from '@nimiplatform/sdk/app';
import { BUILTIN_EXERCISES } from '../../wger/exerciseCatalog';
import { createStarterWgerState } from '../../wger/starterData';
import {
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  setRequireRuntimeOverride,
} from '../runtime';
import {
  buildProgressAnalysisMessages,
  buildRoutineBuilderMessages,
  convertGeneratedPlanToRoutine,
  parseGeneratedRoutineOutput,
  parseProgressAnalysisOutput,
  streamAnalyzeProgress,
  streamBuildRoutine,
  TRAINER_SLOT_ID,
} from '../trainer';

afterEach(() => {
  setRequireRuntimeOverride(null);
});

describe('wger AI Strength Coach & Routine Builder (trainer slot)', () => {
  it('parses fenced JSON routine output, matches catalog exercises, and converts for 1-click save', () => {
    const raw = [
      'Here is your personalized progressive routine:',
      '```json',
      JSON.stringify({
        name: '4-Day Upper/Lower Powerbuilding',
        description: 'Balances heavy compound barbell lifts with hypertrophy accessories.',
        daysPerWeek: 4,
        progressionRule: 'Add 2.5 kg once all sets hit the top of the rep range.',
        days: [
          {
            name: 'Day 1 — Upper Strength',
            focus: 'Chest & Back',
            exercises: [
              {
                name: 'Barbell Bench Press',
                sets: 4,
                reps: '6-8',
                targetWeight: 185,
                restSec: 150,
                note: 'Control eccentric',
              },
              {
                name: 'Bent-Over Barbell Row',
                sets: 4,
                reps: '8-10',
                targetWeight: 155,
                restSec: 120,
              },
            ],
          },
          {
            name: 'Day 2 — Lower Strength',
            focus: 'Quads & Posterior Chain',
            exercises: [
              {
                name: 'Back Squat',
                sets: 4,
                reps: '5',
                targetWeight: 225,
                restSec: 180,
              },
            ],
          },
        ],
      }),
      '```',
    ].join('\n');

    const plan = parseGeneratedRoutineOutput(raw, {
      unit: 'lb',
      defaultDaysPerWeek: 4,
      catalog: BUILTIN_EXERCISES,
    });

    expect(plan).not.toBeNull();
    expect(plan!.name).toBe('4-Day Upper/Lower Powerbuilding');
    expect(plan!.days).toHaveLength(2);
    expect(plan!.days[0]!.slots[0]!.matchedExerciseId).toBe('ex-barbell-bench-press');
    // 185 lb -> ~83.9 kg
    expect(plan!.days[0]!.slots[0]!.targetWeightKg).toBeCloseTo(83.9, 0);
    expect(plan!.days[0]!.slots[1]!.matchedExerciseId).toBe('ex-barbell-bent-over-row');
    expect(plan!.days[1]!.slots[0]!.matchedExerciseId).toBe('ex-barbell-back-squat');

    const routine = convertGeneratedPlanToRoutine(plan!);
    expect(routine.source).toBe('ai-coach');
    expect(routine.days).toHaveLength(2);
    expect(routine.days[0]!.slots[0]!.exerciseId).toBe('ex-barbell-bench-press');
  });

  it('supports markdown bullet fallback when model omits JSON', () => {
    const raw = [
      '# 3-Day Kettlebell & Bodyweight Plan',
      '- Kettlebell Goblet Squat: 4x10 @ 24kg',
      '- Push-Up: 3x15 @ 0kg',
      '- Pull-Up: 3x8 @ 10kg',
    ].join('\n');

    const plan = parseGeneratedRoutineOutput(raw, { unit: 'kg', catalog: BUILTIN_EXERCISES });
    expect(plan).not.toBeNull();
    expect(plan!.days[0]!.slots).toHaveLength(3);
    expect(plan!.days[0]!.slots[0]!.matchedExerciseId).toBe('ex-kettlebell-goblet-squat');
    expect(plan!.days[0]!.slots[0]!.targetWeightKg).toBe(24);
  });

  it('parses Volume & PR progression/deload analysis JSON and markdown fallback', () => {
    const raw = JSON.stringify({
      readiness: 'deload',
      headline: 'Time for a 1-Week Fatigue Deload',
      volumeSummary: 'Tonnage rose 24% across 4 straight weeks with recent neutral impressions.',
      targets: [
        {
          exerciseName: 'Barbell Bench Press',
          currentBest: '82.5 kg × 7 (1RM 101.8 kg)',
          nextTarget: '70 kg × 5 × 2 sets (deload)',
          rationale: 'Cut weekly volume 40% while preserving bar speed.',
        },
      ],
      muscleBalanceNotes: ['Core set share is below 9% — add 2 sets of cable crunches.'],
      recoveryTips: ['Prioritize 8 hours of sleep and keep RPE <= 6 this week.'],
    });

    const report = parseProgressAnalysisOutput(raw);
    expect(report.readiness).toBe('deload');
    expect(report.targets).toHaveLength(1);
    expect(report.muscleBalanceNotes[0]).toContain('Core');

    const fallback = parseProgressAnalysisOutput(
      'Strong momentum! Consider a light deload next week.\nKeep bench steady.',
    );
    expect(fallback.readiness).toBe('deload');
  });

  it('streams routine generation through trainer slot and respects connection-required guard', async () => {
    const messages = buildRoutineBuilderMessages({
      goal: 'Strength',
      daysPerWeek: 3,
      equipment: ['Barbell', 'Bodyweight'],
      unit: 'kg',
      notes: 'Focus on big 3 compounds',
      catalog: BUILTIN_EXERCISES,
    });
    expect(messages).toHaveLength(2);
    expect(messages[1]!.text).toContain('Barbell');

    // 1. Disconnected guard returns connection-required cleanly
    setRequireRuntimeOverride(async (opts) => {
      expect(opts?.slotId).toBe(TRAINER_SLOT_ID);
      return {
        ok: false,
        reason: 'disconnected',
        reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
        prompted: true,
        slotId: TRAINER_SLOT_ID,
      };
    });

    const blocked = await streamBuildRoutine({
      goal: 'Strength',
      daysPerWeek: 3,
      equipment: ['Barbell'],
      unit: 'kg',
      notes: '',
      catalog: BUILTIN_EXERCISES,
    });
    expect(blocked.status).toBe('connection-required');

    // 2. Connected stream emits deltas and completes with parsed plan
    const payload = JSON.stringify({
      name: '3-Day Barbell Foundation',
      description: 'Compound progressive overload',
      daysPerWeek: 3,
      progressionRule: 'Add 2.5 kg weekly',
      days: [
        {
          name: 'Day 1',
          focus: 'Full Body',
          exercises: [{ name: 'Barbell Back Squat', sets: 3, reps: '5', targetWeight: 100 }],
        },
      ],
    });

    const scopeController = new AbortController();
    setRequireRuntimeOverride(async () => ({
      ok: true,
      scope: {
        signal: scopeController.signal,
        client: {
          ai: {
            text: {
              streamTurn: vi.fn(async () => ({
                cancel: vi.fn(async () => undefined),
                async *[Symbol.asyncIterator](): AsyncIterator<NimiLocalAppTextTurnEvent> {
                  yield { type: 'delta', text: payload.slice(0, 40) } as NimiLocalAppTextTurnEvent;
                  yield { type: 'delta', text: payload.slice(40) } as NimiLocalAppTextTurnEvent;
                  yield { type: 'completed' } as NimiLocalAppTextTurnEvent;
                },
              })),
            },
          },
        },
      } as never,
    }));

    const deltas: string[] = [];
    const ok = await streamBuildRoutine({
      goal: 'Strength',
      daysPerWeek: 3,
      equipment: ['Barbell'],
      unit: 'kg',
      notes: '',
      catalog: BUILTIN_EXERCISES,
      onDelta: (d) => deltas.push(d),
    });

    expect(ok.status).toBe('completed');
    if (ok.status === 'completed') {
      expect(ok.plan.name).toBe('3-Day Barbell Foundation');
      expect(deltas.length).toBe(2);
    }

    // 3. Progress analysis streams cleanly too
    const starter = createStarterWgerState('2026-05-15');
    const analysisMsgs = buildProgressAnalysisMessages({
      sessions: starter.sessions,
      unit: 'kg',
      todayIso: '2026-05-15',
    });
    expect(analysisMsgs[1]!.text).toContain('Barbell Bench Press');

    const analysisResult = await streamAnalyzeProgress({
      sessions: starter.sessions,
      unit: 'kg',
      todayIso: '2026-05-15',
    });
    expect(analysisResult.status).toBe('completed');
  });
});
