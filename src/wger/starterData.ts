import { findExerciseById } from './exerciseCatalog';
import {
  addDaysToIso,
  calculateSessionVolumeKg,
  countCompletedSets,
  estimateWorkoutCalories,
  getTodayIso,
} from './strengthMath';
import type {
  BodyMetricEntry,
  CompletedExerciseLog,
  LoggedSet,
  Routine,
  SessionImpression,
  WgerState,
  WorkoutSessionRecord,
} from './types';

function makeStarterRoutines(todayIso: string): Routine[] {
  const createdAt = `${addDaysToIso(todayIso, -35)}T08:00:00.000Z`;
  return [
    {
      id: 'routine-ppl',
      name: 'Push / Pull / Legs (PPL)',
      description:
        'Classic 6-day strength & hypertrophy split balancing compound progression with targeted isolation.',
      daysPerWeek: 6,
      source: 'starter',
      createdAt,
      days: [
        {
          id: 'day-ppl-push',
          name: 'Push — Chest, Shoulders & Triceps',
          focus: 'Horizontal & vertical pressing',
          slots: [
            {
              id: 'slot-ppl-p1',
              exerciseId: 'ex-barbell-bench-press',
              sets: 4,
              reps: '6-8',
              targetWeightKg: 82.5,
              restSec: 150,
            },
            {
              id: 'slot-ppl-p2',
              exerciseId: 'ex-incline-dumbbell-press',
              sets: 3,
              reps: '8-10',
              targetWeightKg: 30,
              restSec: 120,
            },
            {
              id: 'slot-ppl-p3',
              exerciseId: 'ex-barbell-overhead-press',
              sets: 3,
              reps: '6-8',
              targetWeightKg: 52.5,
              restSec: 150,
            },
            {
              id: 'slot-ppl-p4',
              exerciseId: 'ex-dumbbell-lateral-raise',
              sets: 3,
              reps: '12-15',
              targetWeightKg: 12,
              restSec: 60,
            },
            {
              id: 'slot-ppl-p5',
              exerciseId: 'ex-cable-triceps-pushdown',
              sets: 3,
              reps: '10-12',
              targetWeightKg: 27.5,
              restSec: 60,
            },
          ],
        },
        {
          id: 'day-ppl-pull',
          name: 'Pull — Back, Rear Delts & Biceps',
          focus: 'Vertical & horizontal pulling',
          slots: [
            {
              id: 'slot-ppl-u1',
              exerciseId: 'ex-conventional-deadlift',
              sets: 3,
              reps: '5',
              targetWeightKg: 140,
              restSec: 180,
            },
            {
              id: 'slot-ppl-u2',
              exerciseId: 'ex-pull-ups',
              sets: 3,
              reps: '8-10',
              targetWeightKg: 10,
              restSec: 120,
            },
            {
              id: 'slot-ppl-u3',
              exerciseId: 'ex-barbell-bent-over-row',
              sets: 3,
              reps: '8-10',
              targetWeightKg: 75,
              restSec: 120,
            },
            {
              id: 'slot-ppl-u4',
              exerciseId: 'ex-cable-face-pull',
              sets: 3,
              reps: '15',
              targetWeightKg: 20,
              restSec: 60,
            },
            {
              id: 'slot-ppl-u5',
              exerciseId: 'ex-incline-dumbbell-curl',
              sets: 3,
              reps: '10-12',
              targetWeightKg: 14,
              restSec: 60,
            },
          ],
        },
        {
          id: 'day-ppl-legs',
          name: 'Legs & Core — Quads, Posterior Chain',
          focus: 'Squat, hip hinge & bracing',
          slots: [
            {
              id: 'slot-ppl-l1',
              exerciseId: 'ex-barbell-back-squat',
              sets: 4,
              reps: '5-6',
              targetWeightKg: 112.5,
              restSec: 180,
            },
            {
              id: 'slot-ppl-l2',
              exerciseId: 'ex-romanian-deadlift',
              sets: 3,
              reps: '8-10',
              targetWeightKg: 95,
              restSec: 150,
            },
            {
              id: 'slot-ppl-l3',
              exerciseId: 'ex-bulgarian-split-squat',
              sets: 3,
              reps: '10',
              targetWeightKg: 22.5,
              restSec: 90,
            },
            {
              id: 'slot-ppl-l4',
              exerciseId: 'ex-lying-leg-curl',
              sets: 3,
              reps: '12',
              targetWeightKg: 45,
              restSec: 75,
            },
            {
              id: 'slot-ppl-l5',
              exerciseId: 'ex-cable-crunch',
              sets: 3,
              reps: '15',
              targetWeightKg: 35,
              restSec: 60,
            },
          ],
        },
      ],
    },
    {
      id: 'routine-upper-lower',
      name: 'Upper / Lower Strength',
      description:
        '4-day athletic strength block pairing heavy primary lifts with balanced upper/lower accessories.',
      daysPerWeek: 4,
      source: 'starter',
      createdAt,
      days: [
        {
          id: 'day-ul-upper-a',
          name: 'Upper A — Heavy Press & Row',
          focus: 'Bench press & barbell row',
          slots: [
            {
              id: 'slot-ul-1',
              exerciseId: 'ex-barbell-bench-press',
              sets: 4,
              reps: '5',
              targetWeightKg: 85,
              restSec: 150,
            },
            {
              id: 'slot-ul-2',
              exerciseId: 'ex-barbell-bent-over-row',
              sets: 4,
              reps: '6-8',
              targetWeightKg: 77.5,
              restSec: 120,
            },
            {
              id: 'slot-ul-3',
              exerciseId: 'ex-seated-dumbbell-shoulder-press',
              sets: 3,
              reps: '8-10',
              targetWeightKg: 24,
              restSec: 120,
            },
            {
              id: 'slot-ul-4',
              exerciseId: 'ex-lat-pulldown',
              sets: 3,
              reps: '10',
              targetWeightKg: 65,
              restSec: 90,
            },
            {
              id: 'slot-ul-5',
              exerciseId: 'ex-barbell-bicep-curl',
              sets: 3,
              reps: '10',
              targetWeightKg: 35,
              restSec: 75,
            },
          ],
        },
        {
          id: 'day-ul-lower-a',
          name: 'Lower A — Squat & Hinge',
          focus: 'Quad-dominant primary + hamstring hinge',
          slots: [
            {
              id: 'slot-ul-6',
              exerciseId: 'ex-barbell-back-squat',
              sets: 4,
              reps: '5',
              targetWeightKg: 115,
              restSec: 180,
            },
            {
              id: 'slot-ul-7',
              exerciseId: 'ex-romanian-deadlift',
              sets: 3,
              reps: '8',
              targetWeightKg: 97.5,
              restSec: 150,
            },
            {
              id: 'slot-ul-8',
              exerciseId: 'ex-leg-press',
              sets: 3,
              reps: '12',
              targetWeightKg: 160,
              restSec: 120,
            },
            {
              id: 'slot-ul-9',
              exerciseId: 'ex-standing-calf-raise',
              sets: 4,
              reps: '12-15',
              targetWeightKg: 70,
              restSec: 60,
            },
            {
              id: 'slot-ul-10',
              exerciseId: 'ex-hanging-leg-raise',
              sets: 3,
              reps: '12',
              targetWeightKg: 0,
              restSec: 75,
            },
          ],
        },
      ],
    },
    {
      id: 'routine-full-body',
      name: 'Full Body 3×5 Foundation',
      description:
        'Time-efficient 3-day compound template for linear barbell progression and core resilience.',
      daysPerWeek: 3,
      source: 'starter',
      createdAt,
      days: [
        {
          id: 'day-fb-a',
          name: 'Full Body A',
          focus: 'Squat, Bench & Row',
          slots: [
            {
              id: 'slot-fb-1',
              exerciseId: 'ex-barbell-back-squat',
              sets: 3,
              reps: '5',
              targetWeightKg: 110,
              restSec: 180,
            },
            {
              id: 'slot-fb-2',
              exerciseId: 'ex-barbell-bench-press',
              sets: 3,
              reps: '5',
              targetWeightKg: 82.5,
              restSec: 150,
            },
            {
              id: 'slot-fb-3',
              exerciseId: 'ex-barbell-bent-over-row',
              sets: 3,
              reps: '8',
              targetWeightKg: 72.5,
              restSec: 120,
            },
            {
              id: 'slot-fb-4',
              exerciseId: 'ex-cable-pallof-press',
              sets: 3,
              reps: '12',
              targetWeightKg: 17.5,
              restSec: 60,
            },
          ],
        },
        {
          id: 'day-fb-b',
          name: 'Full Body B',
          focus: 'Deadlift, OHP & Chin-Ups',
          slots: [
            {
              id: 'slot-fb-5',
              exerciseId: 'ex-conventional-deadlift',
              sets: 3,
              reps: '5',
              targetWeightKg: 137.5,
              restSec: 180,
            },
            {
              id: 'slot-fb-6',
              exerciseId: 'ex-barbell-overhead-press',
              sets: 3,
              reps: '5',
              targetWeightKg: 52.5,
              restSec: 150,
            },
            {
              id: 'slot-fb-7',
              exerciseId: 'ex-chin-ups',
              sets: 3,
              reps: '8',
              targetWeightKg: 7.5,
              restSec: 120,
            },
            {
              id: 'slot-fb-8',
              exerciseId: 'ex-kettlebell-goblet-squat',
              sets: 3,
              reps: '12',
              targetWeightKg: 24,
              restSec: 90,
            },
          ],
        },
      ],
    },
  ];
}

function buildLoggedExercise(
  sessionPrefix: string,
  exerciseId: string,
  setsSpec: readonly [number, number, boolean?][],
): CompletedExerciseLog {
  const ex = findExerciseById(exerciseId);
  const sets: LoggedSet[] = setsSpec.map(([weightKg, reps, isPr], idx) => ({
    id: `${sessionPrefix}-${exerciseId}-s${idx + 1}`,
    setNumber: idx + 1,
    weightKg,
    reps,
    completed: true,
    isPr: isPr ?? false,
  }));

  return {
    exerciseId,
    exerciseName: ex?.name ?? exerciseId,
    muscleGroup: ex?.muscleGroup ?? 'Chest',
    equipment: ex?.equipment ?? 'Barbell',
    sets,
  };
}

function makeSession(input: {
  readonly id: string;
  readonly date: string;
  readonly durationMinutes: number;
  readonly routineId: string;
  readonly routineName: string;
  readonly dayName: string;
  readonly impression: SessionImpression;
  readonly notes: string;
  readonly bodyWeightKg: number;
  readonly exercises: readonly CompletedExerciseLog[];
}): WorkoutSessionRecord {
  const totalVolumeKg = calculateSessionVolumeKg(input.exercises);
  const completedSets = countCompletedSets(input.exercises);
  const prCount = input.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.isPr).length,
    0,
  );
  const estimatedCalories = estimateWorkoutCalories({
    durationMinutes: input.durationMinutes,
    completedSets,
    totalVolumeKg,
    bodyWeightKg: input.bodyWeightKg,
  });

  const startedAt = `${input.date}T17:30:00.000Z`;
  const finishedAt = new Date(
    Date.parse(startedAt) + input.durationMinutes * 60_000,
  ).toISOString();

  return {
    id: input.id,
    date: input.date,
    startedAt,
    finishedAt,
    durationMinutes: input.durationMinutes,
    routineId: input.routineId,
    routineName: input.routineName,
    dayName: input.dayName,
    exercises: input.exercises,
    totalVolumeKg,
    completedSets,
    prCount,
    estimatedCalories,
    impression: input.impression,
    notes: input.notes,
  };
}

function makeStarterSessions(todayIso: string): WorkoutSessionRecord[] {
  const specs: Array<{
    daysAgo: number;
    kind: 'push' | 'pull' | 'legs';
    duration: number;
    impression: SessionImpression;
    notes: string;
    prog: number; // progressive load step 0..3
  }> = [
    { daysAgo: 29, kind: 'push', duration: 52, impression: 'good', notes: 'Clean bar speed on bench press.', prog: 0 },
    { daysAgo: 27, kind: 'pull', duration: 56, impression: 'good', notes: 'Solid hinge tension on deadlifts.', prog: 0 },
    { daysAgo: 25, kind: 'legs', duration: 58, impression: 'neutral', notes: 'Deep squats, hamstrings felt tight.', prog: 0 },
    { daysAgo: 22, kind: 'push', duration: 54, impression: 'good', notes: 'Added 2.5 kg to flat bench.', prog: 1 },
    { daysAgo: 20, kind: 'pull', duration: 55, impression: 'good', notes: 'Strict chest-to-bar pull-ups.', prog: 1 },
    { daysAgo: 18, kind: 'legs', duration: 60, impression: 'good', notes: 'Strong squat depth and RDL stretch.', prog: 1 },
    { daysAgo: 15, kind: 'push', duration: 53, impression: 'neutral', notes: 'Slight shoulder fatigue on OHP.', prog: 1 },
    { daysAgo: 13, kind: 'pull', duration: 58, impression: 'good', notes: 'Deadlift 135 kg moved smoothly.', prog: 2 },
    { daysAgo: 11, kind: 'legs', duration: 62, impression: 'good', notes: 'Back squat 110 kg × 6 felt controlled.', prog: 2 },
    { daysAgo: 8, kind: 'push', duration: 55, impression: 'good', notes: 'Bench 80 kg × 8 top set locked in.', prog: 2 },
    { daysAgo: 6, kind: 'pull', duration: 57, impression: 'good', notes: 'Weighted pull-ups +10 kg steady.', prog: 2 },
    { daysAgo: 4, kind: 'legs', duration: 61, impression: 'good', notes: 'Hit new Squat 112.5 kg × 5 PR!', prog: 3 },
    { daysAgo: 2, kind: 'push', duration: 56, impression: 'good', notes: 'Bench 82.5 kg × 7 felt crisp.', prog: 3 },
    { daysAgo: 1, kind: 'pull', duration: 59, impression: 'good', notes: 'Deadlift 140 kg × 5 PR with crisp bracing.', prog: 3 },
  ];

  return specs
    .map((spec, idx) => {
      const date = addDaysToIso(todayIso, -spec.daysAgo);
      const id = `session-starter-${idx + 1}`;
      const p = spec.prog;
      const bw = 79.4 - idx * 0.09;

      if (spec.kind === 'push') {
        return makeSession({
          id,
          date,
          durationMinutes: spec.duration,
          routineId: 'routine-ppl',
          routineName: 'Push / Pull / Legs (PPL)',
          dayName: 'Push — Chest, Shoulders & Triceps',
          impression: spec.impression,
          notes: spec.notes,
          bodyWeightKg: bw,
          exercises: [
            buildLoggedExercise(id, 'ex-barbell-bench-press', [
              [75 + p * 2.5, 8],
              [75 + p * 2.5, 7],
              [75 + p * 2.5, 7, p === 3],
            ]),
            buildLoggedExercise(id, 'ex-incline-dumbbell-press', [
              [26 + p * 1.25, 10],
              [26 + p * 1.25, 9],
              [26 + p * 1.25, 9],
            ]),
            buildLoggedExercise(id, 'ex-barbell-overhead-press', [
              [47.5 + p * 1.5, 8],
              [47.5 + p * 1.5, 7],
              [47.5 + p * 1.5, 7],
            ]),
            buildLoggedExercise(id, 'ex-dumbbell-lateral-raise', [
              [10 + p * 0.5, 15],
              [10 + p * 0.5, 14],
              [10 + p * 0.5, 13],
            ]),
            buildLoggedExercise(id, 'ex-cable-triceps-pushdown', [
              [25 + p * 1, 12],
              [25 + p * 1, 12],
              [25 + p * 1, 11],
            ]),
          ],
        });
      }

      if (spec.kind === 'pull') {
        return makeSession({
          id,
          date,
          durationMinutes: spec.duration,
          routineId: 'routine-ppl',
          routineName: 'Push / Pull / Legs (PPL)',
          dayName: 'Pull — Back, Rear Delts & Biceps',
          impression: spec.impression,
          notes: spec.notes,
          bodyWeightKg: bw,
          exercises: [
            buildLoggedExercise(id, 'ex-conventional-deadlift', [
              [125 + p * 5, 5],
              [125 + p * 5, 5],
              [125 + p * 5, 5, p === 3],
            ]),
            buildLoggedExercise(id, 'ex-pull-ups', [
              [5 + p * 1.5, 9],
              [5 + p * 1.5, 8],
              [5 + p * 1.5, 8],
            ]),
            buildLoggedExercise(id, 'ex-barbell-bent-over-row', [
              [67.5 + p * 2.5, 10],
              [67.5 + p * 2.5, 9],
              [67.5 + p * 2.5, 9],
            ]),
            buildLoggedExercise(id, 'ex-cable-face-pull', [
              [18 + p * 0.5, 15],
              [18 + p * 0.5, 15],
              [18 + p * 0.5, 15],
            ]),
            buildLoggedExercise(id, 'ex-incline-dumbbell-curl', [
              [12 + p * 0.5, 12],
              [12 + p * 0.5, 11],
              [12 + p * 0.5, 10],
            ]),
          ],
        });
      }

      return makeSession({
        id,
        date,
        durationMinutes: spec.duration,
        routineId: 'routine-ppl',
        routineName: 'Push / Pull / Legs (PPL)',
        dayName: 'Legs & Core — Quads, Posterior Chain',
        impression: spec.impression,
        notes: spec.notes,
        bodyWeightKg: bw,
        exercises: [
          buildLoggedExercise(id, 'ex-barbell-back-squat', [
            [100 + p * 4, 6],
            [100 + p * 4, 6],
            [100 + p * 4, 5, p === 3],
          ]),
          buildLoggedExercise(id, 'ex-romanian-deadlift', [
            [85 + p * 3.5, 10],
            [85 + p * 3.5, 9],
            [85 + p * 3.5, 9],
          ]),
          buildLoggedExercise(id, 'ex-bulgarian-split-squat', [
            [20 + p * 1, 10],
            [20 + p * 1, 10],
            [20 + p * 1, 10],
          ]),
          buildLoggedExercise(id, 'ex-lying-leg-curl', [
            [40 + p * 1.5, 12],
            [40 + p * 1.5, 12],
          ]),
          buildLoggedExercise(id, 'ex-cable-crunch', [
            [32.5 + p * 1, 15],
            [32.5 + p * 1, 15],
            [32.5 + p * 1, 14],
          ]),
        ],
      });
    })
    .reverse(); // Most recent first
}

function makeStarterBodyMetrics(todayIso: string): BodyMetricEntry[] {
  const points: Array<{
    daysAgo: number;
    weightKg: number;
    bodyFatPct?: number;
    waistCm?: number;
    chestCm?: number;
    bicepsCm?: number;
    thighsCm?: number;
    notes?: string;
  }> = [
    { daysAgo: 29, weightKg: 79.4, bodyFatPct: 16.4, waistCm: 84.5, chestCm: 101.8, bicepsCm: 37.2, thighsCm: 59.0, notes: 'Cycle start morning weigh-in' },
    { daysAgo: 26, weightKg: 79.3 },
    { daysAgo: 23, weightKg: 79.1, bodyFatPct: 16.2, waistCm: 84.2 },
    { daysAgo: 21, weightKg: 79.2 },
    { daysAgo: 18, weightKg: 78.9, bodyFatPct: 16.0, waistCm: 83.9, chestCm: 102.0 },
    { daysAgo: 15, weightKg: 78.7 },
    { daysAgo: 12, weightKg: 78.8, bodyFatPct: 15.9, waistCm: 83.6, bicepsCm: 37.4 },
    { daysAgo: 10, weightKg: 78.5 },
    { daysAgo: 7, weightKg: 78.4, bodyFatPct: 15.8, waistCm: 83.4, chestCm: 102.3, thighsCm: 59.4 },
    { daysAgo: 4, weightKg: 78.2 },
    { daysAgo: 2, weightKg: 78.3 },
    { daysAgo: 0, weightKg: 78.1, bodyFatPct: 15.6, waistCm: 83.0, chestCm: 102.5, bicepsCm: 37.6, thighsCm: 59.6, notes: 'Lean recomp right on pace' },
  ];

  return points
    .map((p, idx) => ({
      id: `metric-starter-${idx + 1}`,
      date: addDaysToIso(todayIso, -p.daysAgo),
      weightKg: p.weightKg,
      ...(p.bodyFatPct !== undefined ? { bodyFatPct: p.bodyFatPct } : {}),
      ...(p.waistCm !== undefined ? { waistCm: p.waistCm } : {}),
      ...(p.chestCm !== undefined ? { chestCm: p.chestCm } : {}),
      ...(p.bicepsCm !== undefined ? { bicepsCm: p.bicepsCm } : {}),
      ...(p.thighsCm !== undefined ? { thighsCm: p.thighsCm } : {}),
      ...(p.notes ? { notes: p.notes } : {}),
    }))
    .reverse();
}

export function createStarterWgerState(todayIso: string = getTodayIso()): WgerState {
  return {
    schemaVersion: 1,
    settings: {
      unit: 'kg',
      defaultRestSec: 90,
      autoStartRestTimer: true,
      themePreference: 'auto',
    },
    customExercises: [],
    routines: makeStarterRoutines(todayIso),
    activeSession: null,
    sessions: makeStarterSessions(todayIso),
    bodyMetrics: makeStarterBodyMetrics(todayIso),
  };
}
