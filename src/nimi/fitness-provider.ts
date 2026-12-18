import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import {
  addDaysToIso,
  getTodayIso,
  isValidIsoDate,
  KG_TO_LB,
} from '../wger/strengthMath';
import { loadWgerState } from '../wger/storage';
import type { MuscleGroup, SessionImpression, WgerState } from '../wger/types';

export const WGER_FITNESS_INTEGRATION_ID = 'io.github.nimiplatform.wger.fitness.v1';
export const WGER_FITNESS_DISPLAY_NAME = 'wger · Strength & Workout Log';
export const WGER_LIST_RECENT_WORKOUTS_OP = 'fitness.list_recent_workouts';

export interface ListRecentWorkoutsInput {
  readonly limit?: number;
  readonly withinDays?: number;
  readonly sinceDate?: string;
}

export interface ExportedWorkoutSession {
  readonly id: string;
  readonly date: string;
  readonly routineName: string;
  readonly dayName: string;
  readonly durationMinutes: number;
  readonly totalVolumeKg: number;
  readonly totalVolumeLb: number;
  readonly completedSets: number;
  readonly prCount: number;
  readonly estimatedCaloriesBurned: number;
  readonly impression: SessionImpression;
  readonly muscleGroups: readonly MuscleGroup[];
  readonly exerciseNames: readonly string[];
}

export interface ListRecentWorkoutsOutput {
  readonly asOfDate: string;
  readonly withinDays: number;
  readonly totalWorkoutsReturned: number;
  readonly summary: {
    readonly totalDurationMinutes: number;
    readonly totalVolumeKg: number;
    readonly totalVolumeLb: number;
    readonly totalEstimatedCaloriesBurned: number;
    readonly totalPrsHit: number;
  };
  readonly workouts: readonly ExportedWorkoutSession[];
}

const LIST_RECENT_WORKOUTS_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    limit: { type: 'integer', minimum: 1, maximum: 50 },
    withinDays: { type: 'integer', minimum: 1, maximum: 365 },
    sinceDate: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
  },
});

const EXPORTED_WORKOUT_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    date: { type: 'string' },
    routineName: { type: 'string' },
    dayName: { type: 'string' },
    durationMinutes: { type: 'integer' },
    totalVolumeKg: { type: 'number' },
    totalVolumeLb: { type: 'number' },
    completedSets: { type: 'integer' },
    prCount: { type: 'integer' },
    estimatedCaloriesBurned: { type: 'integer' },
    impression: { type: 'string' },
    muscleGroups: { type: 'array', items: { type: 'string' } },
    exerciseNames: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'id',
    'date',
    'routineName',
    'dayName',
    'durationMinutes',
    'totalVolumeKg',
    'totalVolumeLb',
    'completedSets',
    'prCount',
    'estimatedCaloriesBurned',
    'impression',
    'muscleGroups',
    'exerciseNames',
  ],
};

const LIST_RECENT_WORKOUTS_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    asOfDate: { type: 'string' },
    withinDays: { type: 'integer' },
    totalWorkoutsReturned: { type: 'integer' },
    summary: {
      type: 'object',
      properties: {
        totalDurationMinutes: { type: 'integer' },
        totalVolumeKg: { type: 'number' },
        totalVolumeLb: { type: 'number' },
        totalEstimatedCaloriesBurned: { type: 'integer' },
        totalPrsHit: { type: 'integer' },
      },
      required: [
        'totalDurationMinutes',
        'totalVolumeKg',
        'totalVolumeLb',
        'totalEstimatedCaloriesBurned',
        'totalPrsHit',
      ],
    },
    workouts: { type: 'array', items: EXPORTED_WORKOUT_SCHEMA },
  },
  required: ['asOfDate', 'withinDays', 'totalWorkoutsReturned', 'summary', 'workouts'],
});

export const WGER_FITNESS_OPERATIONS: readonly NimiIntegrationProviderOperation[] = Object.freeze([
  {
    name: WGER_LIST_RECENT_WORKOUTS_OP,
    displayName: 'List recent logged strength workouts',
    description:
      'Read recent logged wger strength training sessions including training volume (kg & lb), duration in minutes, completed sets, PR count, trained muscle groups, and estimated calories burned.',
    inputSchemaJson: LIST_RECENT_WORKOUTS_INPUT_SCHEMA,
    outputSchemaJson: LIST_RECENT_WORKOUTS_OUTPUT_SCHEMA,
    effect: 'read',
    supportsCancel: false,
    retryPolicy: 'none',
  },
]);

export function selectRecentWorkoutsSnapshot(
  state: WgerState,
  input: ListRecentWorkoutsInput = {},
  todayIso: string = getTodayIso(),
): ListRecentWorkoutsOutput {
  const rawWithinDays =
    typeof input.withinDays === 'number' && Number.isFinite(input.withinDays)
      ? Math.trunc(input.withinDays)
      : 14;
  const withinDays = Math.max(1, Math.min(365, rawWithinDays));

  const rawLimit =
    typeof input.limit === 'number' && Number.isFinite(input.limit)
      ? Math.trunc(input.limit)
      : 15;
  const limit = Math.max(1, Math.min(50, rawLimit));

  const cutoffDate =
    typeof input.sinceDate === 'string' && isValidIsoDate(input.sinceDate)
      ? input.sinceDate
      : addDaysToIso(todayIso, -withinDays);

  const filtered = [...state.sessions]
    .filter((s) => s.date >= cutoffDate)
    .sort((a, b) => b.date.localeCompare(a.date) || b.finishedAt.localeCompare(a.finishedAt))
    .slice(0, limit);

  const workouts: ExportedWorkoutSession[] = filtered.map((s) => {
    const muscleSet = new Set<MuscleGroup>();
    const exerciseNames: string[] = [];
    for (const ex of s.exercises) {
      muscleSet.add(ex.muscleGroup);
      exerciseNames.push(ex.exerciseName);
    }
    const totalVolumeKg = Math.round(s.totalVolumeKg * 10) / 10;
    const totalVolumeLb = Math.round(totalVolumeKg * KG_TO_LB * 10) / 10;
    return {
      id: s.id,
      date: s.date,
      routineName: s.routineName,
      dayName: s.dayName,
      durationMinutes: s.durationMinutes,
      totalVolumeKg,
      totalVolumeLb,
      completedSets: s.completedSets,
      prCount: s.prCount,
      estimatedCaloriesBurned: s.estimatedCalories,
      impression: s.impression,
      muscleGroups: [...muscleSet],
      exerciseNames,
    };
  });

  const totalVolumeKg =
    Math.round(workouts.reduce((sum, w) => sum + w.totalVolumeKg, 0) * 10) / 10;

  return {
    asOfDate: todayIso,
    withinDays,
    totalWorkoutsReturned: workouts.length,
    summary: {
      totalDurationMinutes: workouts.reduce((sum, w) => sum + w.durationMinutes, 0),
      totalVolumeKg,
      totalVolumeLb: Math.round(totalVolumeKg * KG_TO_LB * 10) / 10,
      totalEstimatedCaloriesBurned: workouts.reduce(
        (sum, w) => sum + w.estimatedCaloriesBurned,
        0,
      ),
      totalPrsHit: workouts.reduce((sum, w) => sum + w.prCount, 0),
    },
    workouts,
  };
}

export function dispatchWgerFitnessOperation(
  readState: () => WgerState,
  operation: string,
  inputJson: string,
  todayIso: string = getTodayIso(),
): unknown {
  let parsed: unknown = {};
  if (inputJson && inputJson.trim().length > 0) {
    try {
      parsed = JSON.parse(inputJson) as unknown;
    } catch {
      throw new Error('WGER_INVALID_INPUT');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('WGER_INVALID_INPUT');
  }
  const obj = parsed as Record<string, unknown>;

  if (operation === WGER_LIST_RECENT_WORKOUTS_OP) {
    return selectRecentWorkoutsSnapshot(
      readState(),
      {
        limit: typeof obj.limit === 'number' ? obj.limit : undefined,
        withinDays: typeof obj.withinDays === 'number' ? obj.withinDays : undefined,
        sinceDate: typeof obj.sinceDate === 'string' ? obj.sinceDate : undefined,
      },
      todayIso,
    );
  }

  throw new Error('WGER_UNSUPPORTED_OPERATION');
}

export async function serveWgerFitnessScope(
  provider: NimiAppIntegrationProvider,
  readState: () => WgerState,
  signal: AbortSignal,
  options: { readonly todayIso?: () => string } = {},
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: WGER_FITNESS_INTEGRATION_ID,
    displayName: WGER_FITNESS_DISPLAY_NAME,
    skill:
      'Read recent logged strength workouts from wger including total volume, session duration, completed sets, PR counts, trained muscle groups, and estimated calories burned.',
    operations: [...WGER_FITNESS_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('WGER_TARGET_MISMATCH');
          }
          const payload = dispatchWgerFitnessOperation(
            readState,
            call.operation,
            call.inputJson,
            options.todayIso?.() ?? getTodayIso(),
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^WGER_[A-Z_]+$/.test(cause.message)
              ? cause.message
              : 'WGER_OPERATION_FAILED';
        }
        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Passively attaches to `<nimi-shell>` and registers `io.github.nimiplatform.wger.fitness.v1`
 * whenever a connected Runtime scope is active. Unregisters cleanly on disconnect/revoke,
 * renders zero intrusive UI, and never opens Nimi Center automatically.
 */
export function attachWgerFitnessProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly readState?: () => WgerState;
  } = {},
): () => void {
  const readState = options.readState ?? loadWgerState;
  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const candidate = (
      scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
    ).integration;
    if (
      !candidate ||
      typeof candidate.registerProvider !== 'function' ||
      typeof candidate.pollProvider !== 'function' ||
      typeof candidate.completeProvider !== 'function' ||
      typeof candidate.unregisterProvider !== 'function'
    ) {
      return;
    }
    const provider = candidate as NimiAppIntegrationProvider;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveWgerFitnessScope(provider, readState, controller.signal)
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
