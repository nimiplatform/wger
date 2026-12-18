import { findExerciseById } from './exerciseCatalog';
import { createStarterWgerState } from './starterData';
import {
  calculateSessionVolumeKg,
  computeHistoricalPrMap,
  countCompletedSets,
  createId,
  estimateWorkoutCalories,
  evaluateActiveSessionPrs,
  getTodayIso,
  parseDefaultReps,
} from './strengthMath';
import type {
  ActiveExerciseLog,
  ActiveWorkoutSession,
  BodyMetricEntry,
  CompletedExerciseLog,
  Exercise,
  LoggedSet,
  Routine,
  RoutineDay,
  SessionImpression,
  UserSettings,
  WgerState,
  WorkoutSessionRecord,
} from './types';

export const WGER_STORAGE_KEY = 'wger.nimi.state.v1';

type StateListener = (next: WgerState) => void;
const listeners = new Set<StateListener>();

export function subscribeWgerState(listener: StateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyListeners(next: WgerState): void {
  for (const fn of listeners) {
    try {
      fn(next);
    } catch {
      // Isolate listener errors
    }
  }
}

export function loadWgerState(todayIso: string = getTodayIso()): WgerState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createStarterWgerState(todayIso);
  }
  try {
    const raw = window.localStorage.getItem(WGER_STORAGE_KEY);
    if (!raw) {
      return createStarterWgerState(todayIso);
    }
    const parsed = JSON.parse(raw) as Partial<WgerState>;
    if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== 1) {
      return createStarterWgerState(todayIso);
    }
    const starter = createStarterWgerState(todayIso);
    return {
      schemaVersion: 1,
      settings: {
        ...starter.settings,
        ...(parsed.settings ?? {}),
      },
      customExercises: Array.isArray(parsed.customExercises) ? parsed.customExercises : [],
      routines: Array.isArray(parsed.routines) ? parsed.routines : starter.routines,
      activeSession: parsed.activeSession ?? null,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : starter.sessions,
      bodyMetrics: Array.isArray(parsed.bodyMetrics) ? parsed.bodyMetrics : starter.bodyMetrics,
    };
  } catch {
    return createStarterWgerState(todayIso);
  }
}

export function saveWgerState(state: WgerState): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(WGER_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted browsers
    }
  }
  notifyListeners(state);
}

export function resetWgerState(todayIso: string = getTodayIso()): WgerState {
  const fresh = createStarterWgerState(todayIso);
  saveWgerState(fresh);
  return fresh;
}

export function exportWgerStateJson(state: WgerState): string {
  return JSON.stringify(state, null, 2);
}

export function importWgerStateJson(rawJson: string): WgerState {
  const parsed = JSON.parse(rawJson) as Partial<WgerState>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.routines)) {
    throw new Error('Invalid wger backup JSON format.');
  }
  const starter = createStarterWgerState();
  return {
    schemaVersion: 1,
    settings: {
      ...starter.settings,
      ...(parsed.settings ?? {}),
    },
    customExercises: Array.isArray(parsed.customExercises) ? parsed.customExercises : [],
    routines: parsed.routines,
    activeSession: parsed.activeSession ?? null,
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    bodyMetrics: Array.isArray(parsed.bodyMetrics) ? parsed.bodyMetrics : [],
  };
}

export function updateSettings(
  state: WgerState,
  patch: Partial<UserSettings>,
): WgerState {
  return {
    ...state,
    settings: {
      ...state.settings,
      ...patch,
    },
  };
}

export function upsertRoutine(state: WgerState, routine: Routine): WgerState {
  const exists = state.routines.some((r) => r.id === routine.id);
  const routines = exists
    ? state.routines.map((r) => (r.id === routine.id ? routine : r))
    : [routine, ...state.routines];
  return { ...state, routines };
}

export function deleteRoutine(state: WgerState, routineId: string): WgerState {
  return {
    ...state,
    routines: state.routines.filter((r) => r.id !== routineId),
  };
}

export function addExerciseToRoutineDay(
  state: WgerState,
  routineId: string,
  dayId: string,
  slot: {
    readonly exerciseId: string;
    readonly sets: number;
    readonly reps: string;
    readonly targetWeightKg: number;
    readonly restSec: number;
  },
): WgerState {
  return {
    ...state,
    routines: state.routines.map((r) => {
      if (r.id !== routineId) return r;
      return {
        ...r,
        days: r.days.map((d) => {
          if (d.id !== dayId) return d;
          return {
            ...d,
            slots: [
              ...d.slots,
              {
                id: createId('slot'),
                exerciseId: slot.exerciseId,
                sets: Math.max(1, Math.min(12, Math.round(slot.sets))),
                reps: slot.reps.trim() || '8-10',
                targetWeightKg: Math.max(0, slot.targetWeightKg),
                restSec: Math.max(15, Math.min(600, Math.round(slot.restSec))),
              },
            ],
          };
        }),
      };
    }),
  };
}

export function removeSlotFromRoutineDay(
  state: WgerState,
  routineId: string,
  dayId: string,
  slotId: string,
): WgerState {
  return {
    ...state,
    routines: state.routines.map((r) => {
      if (r.id !== routineId) return r;
      return {
        ...r,
        days: r.days.map((d) => {
          if (d.id !== dayId) return d;
          return {
            ...d,
            slots: d.slots.filter((s) => s.id !== slotId),
          };
        }),
      };
    }),
  };
}

export function startRoutineWorkoutSession(
  state: WgerState,
  routine: Routine,
  day: RoutineDay,
  now: Date = new Date(),
): WgerState {
  const exercises: ActiveExerciseLog[] = day.slots.map((slot) => {
    const defaultReps = parseDefaultReps(slot.reps);
    const sets: LoggedSet[] = Array.from({ length: Math.max(1, slot.sets) }, (_, idx) => ({
      id: createId('set'),
      setNumber: idx + 1,
      weightKg: slot.targetWeightKg,
      reps: defaultReps,
      completed: false,
    }));
    return {
      id: createId('aex'),
      exerciseId: slot.exerciseId,
      restSec: slot.restSec || state.settings.defaultRestSec,
      targetReps: slot.reps,
      sets,
    };
  });

  const activeSession: ActiveWorkoutSession = {
    id: createId('live'),
    routineId: routine.id,
    routineName: routine.name,
    dayId: day.id,
    dayName: day.name,
    startedAt: now.toISOString(),
    exercises,
    impression: 'good',
    notes: '',
  };

  return { ...state, activeSession };
}

export function startFreestyleWorkoutSession(
  state: WgerState,
  initialExerciseIds: readonly string[] = [],
  now: Date = new Date(),
): WgerState {
  const exercises: ActiveExerciseLog[] = initialExerciseIds.map((exerciseId) => {
    const ex = findExerciseById(exerciseId, state.customExercises);
    return {
      id: createId('aex'),
      exerciseId,
      restSec: ex?.defaultRestSec ?? state.settings.defaultRestSec,
      targetReps: '8-10',
      sets: [1, 2, 3].map((n) => ({
        id: createId('set'),
        setNumber: n,
        weightKg: ex?.equipment === 'Bodyweight' ? 0 : 40,
        reps: 8,
        completed: false,
      })),
    };
  });

  const activeSession: ActiveWorkoutSession = {
    id: createId('live'),
    routineId: null,
    routineName: 'Freestyle Workout',
    dayId: null,
    dayName: 'Open Gym Session',
    startedAt: now.toISOString(),
    exercises,
    impression: 'good',
    notes: '',
  };

  return { ...state, activeSession };
}

export function updateActiveSession(
  state: WgerState,
  updater: (session: ActiveWorkoutSession) => ActiveWorkoutSession,
): WgerState {
  if (!state.activeSession) return state;
  return {
    ...state,
    activeSession: updater(state.activeSession),
  };
}

export function addExerciseToActiveSession(
  state: WgerState,
  exerciseId: string,
): WgerState {
  if (!state.activeSession) {
    return startFreestyleWorkoutSession(state, [exerciseId]);
  }
  const ex = findExerciseById(exerciseId, state.customExercises);
  const newLog: ActiveExerciseLog = {
    id: createId('aex'),
    exerciseId,
    restSec: ex?.defaultRestSec ?? state.settings.defaultRestSec,
    targetReps: '8-10',
    sets: [1, 2, 3].map((n) => ({
      id: createId('set'),
      setNumber: n,
      weightKg: ex?.equipment === 'Bodyweight' ? 0 : 40,
      reps: 8,
      completed: false,
    })),
  };

  return {
    ...state,
    activeSession: {
      ...state.activeSession,
      exercises: [...state.activeSession.exercises, newLog],
    },
  };
}

export function discardActiveSession(state: WgerState): WgerState {
  return { ...state, activeSession: null };
}

export function finishActiveSession(
  state: WgerState,
  options: {
    readonly now?: Date;
    readonly impression?: SessionImpression;
    readonly notes?: string;
  } = {},
): { readonly state: WgerState; readonly record: WorkoutSessionRecord | null } {
  const active = state.activeSession;
  if (!active) return { state, record: null };

  const now = options.now ?? new Date();
  const historicalPrs = computeHistoricalPrMap(state.sessions);
  const evaluation = evaluateActiveSessionPrs(active.exercises, historicalPrs);

  const completedExercises: CompletedExerciseLog[] = active.exercises
    .map((aex) => {
      const exMeta = findExerciseById(aex.exerciseId, state.customExercises);
      const checkedSets = aex.sets
        .filter((s) => s.completed)
        .map((s) => ({
          ...s,
          isPr: evaluation.bySetId.get(s.id)?.isPr ?? false,
        }));
      return {
        exerciseId: aex.exerciseId,
        exerciseName: exMeta?.name ?? aex.exerciseId,
        muscleGroup: exMeta?.muscleGroup ?? 'Chest',
        equipment: exMeta?.equipment ?? 'Barbell',
        sets: checkedSets,
      };
    })
    .filter((ex) => ex.sets.length > 0);

  const startedMs = Date.parse(active.startedAt);
  const elapsedMinutes = Number.isFinite(startedMs)
    ? Math.max(1, Math.round((now.getTime() - startedMs) / 60_000))
    : 35;

  const totalVolumeKg = calculateSessionVolumeKg(completedExercises);
  const completedSets = countCompletedSets(completedExercises);
  const latestBodyWeightKg = state.bodyMetrics[0]?.weightKg;
  const estimatedCalories = estimateWorkoutCalories({
    durationMinutes: elapsedMinutes,
    completedSets,
    totalVolumeKg,
    bodyWeightKg: latestBodyWeightKg,
  });

  const record: WorkoutSessionRecord = {
    id: createId('session'),
    date: getTodayIso(now),
    startedAt: active.startedAt,
    finishedAt: now.toISOString(),
    durationMinutes: elapsedMinutes,
    routineId: active.routineId,
    routineName: active.routineName,
    dayName: active.dayName,
    exercises: completedExercises,
    totalVolumeKg,
    completedSets,
    prCount: evaluation.prCount,
    estimatedCalories,
    impression: options.impression ?? active.impression,
    notes: options.notes ?? active.notes,
  };

  return {
    record,
    state: {
      ...state,
      activeSession: null,
      sessions: [record, ...state.sessions],
    },
  };
}

export function deleteWorkoutSession(state: WgerState, sessionId: string): WgerState {
  return {
    ...state,
    sessions: state.sessions.filter((s) => s.id !== sessionId),
  };
}

export function addCustomExercise(
  state: WgerState,
  input: Omit<Exercise, 'id' | 'isCustom'>,
): { readonly state: WgerState; readonly exercise: Exercise } {
  const exercise: Exercise = {
    ...input,
    id: createId('custom-ex'),
    isCustom: true,
  };
  return {
    exercise,
    state: {
      ...state,
      customExercises: [exercise, ...state.customExercises],
    },
  };
}

export function deleteCustomExercise(state: WgerState, exerciseId: string): WgerState {
  return {
    ...state,
    customExercises: state.customExercises.filter((e) => e.id !== exerciseId),
  };
}

export function addBodyMetricEntry(
  state: WgerState,
  entry: Omit<BodyMetricEntry, 'id'>,
): WgerState {
  const nextEntry: BodyMetricEntry = {
    ...entry,
    id: createId('metric'),
  };
  const bodyMetrics = [nextEntry, ...state.bodyMetrics].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  return { ...state, bodyMetrics };
}

export function deleteBodyMetricEntry(state: WgerState, entryId: string): WgerState {
  return {
    ...state,
    bodyMetrics: state.bodyMetrics.filter((e) => e.id !== entryId),
  };
}
