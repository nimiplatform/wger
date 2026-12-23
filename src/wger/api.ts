import type {
  WgerExerciseInfo,
  WgerLiveSnapshot,
  WgerNutritionPlan,
  WgerRoutine,
  WgerUnitOption,
  WgerUserProfile,
  WgerWeightEntry,
  WgerWorkoutLog,
  WgerWorkoutSession,
} from './types';

export const WGER_USER_CONFIRMED_HEADER = 'x-wger-user-confirmed';

export class WgerApiError extends Error {
  readonly statusCode: number;
  readonly endpoint: string;

  constructor(message: string, statusCode: number, endpoint: string) {
    super(message);
    this.name = 'WgerApiError';
    this.statusCode = statusCode;
    this.endpoint = endpoint;
  }
}

export interface WgerApiClientOptions {
  readonly proxyBaseUrl: string;
  readonly fetchImpl?: typeof fetch;
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function unwrapDrfResults(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
  }
  const results = asObj(payload).results;
  if (!Array.isArray(results)) return [];
  return results.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
}

function str(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function nullableStr(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val : null;
}

function num(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() && Number.isFinite(Number(val))) return Number(val);
  return fallback;
}

function nullableNum(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() && Number.isFinite(Number(val))) return Number(val);
  return null;
}

function stripHtml(text: string): string {
  return text.replace(/<[^>]+>/gu, ' ').replace(/\s+/gu, ' ').trim();
}

function normalizeRoutine(raw: Record<string, unknown>): WgerRoutine {
  return {
    id: num(raw.id),
    name: str(raw.name, 'Untitled Routine'),
    description: str(raw.description),
    start: nullableStr(raw.start),
    end: nullableStr(raw.end),
    fitInWeek: Boolean(raw.fit_in_week),
    created: str(raw.created),
  };
}

function idStr(val: unknown): string {
  if (typeof val === 'string' && val.trim()) return val.trim();
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return '';
}

function nullableIdStr(val: unknown): string | null {
  const s = idStr(val);
  return s ? s : null;
}

function normalizeSession(raw: Record<string, unknown>): WgerWorkoutSession {
  return {
    id: idStr(raw.id),
    routine: nullableNum(raw.routine),
    day: nullableNum(raw.day),
    notes: str(raw.notes),
    impression: num(raw.impression, 2),
    datetimeStart: nullableStr(raw.datetime_start),
    datetimeEnd: nullableStr(raw.datetime_end),
  };
}

function normalizeWorkoutLog(raw: Record<string, unknown>): WgerWorkoutLog {
  return {
    id: idStr(raw.id),
    date: str(raw.date),
    session: nullableIdStr(raw.session),
    routine: nullableNum(raw.routine),
    exercise: num(raw.exercise),
    repetitions: nullableNum(raw.repetitions),
    repetitionsUnit: nullableNum(raw.repetitions_unit),
    weight: nullableNum(raw.weight),
    weightUnit: nullableNum(raw.weight_unit),
    rir: nullableStr(raw.rir),
    notes: str(raw.notes),
  };
}

function normalizeExerciseInfo(raw: Record<string, unknown>): WgerExerciseInfo {
  const translations = Array.isArray(raw.translations) ? raw.translations : [];
  const english =
    translations.find(
      (t) =>
        t &&
        typeof t === 'object' &&
        ((t as Record<string, unknown>).language === 2 ||
          (t as Record<string, unknown>).language === 'en'),
    ) ?? translations[0];
  const tr = asObj(english);
  const categoryObj = asObj(raw.category);
  const muscles = Array.isArray(raw.muscles)
    ? raw.muscles
        .map((m) => str(asObj(m).name_en || asObj(m).name))
        .filter(Boolean)
    : [];
  const equipment = Array.isArray(raw.equipment)
    ? raw.equipment.map((e) => str(asObj(e).name)).filter(Boolean)
    : [];

  return {
    id: num(raw.id),
    name: str(tr.name) || str(raw.name) || `Exercise #${num(raw.id)}`,
    description: stripHtml(str(tr.description || raw.description)),
    category: str(categoryObj.name, 'General'),
    muscles,
    equipment,
  };
}

function normalizeWeightEntry(raw: Record<string, unknown>): WgerWeightEntry {
  return {
    id: idStr(raw.id),
    date: str(raw.date),
    weight: num(raw.weight),
  };
}

export function selectDefaultWeightUnitId(
  units: readonly WgerUnitOption[],
  preferredUnit = 'kg',
): number {
  const needle = preferredUnit.trim().toLowerCase();
  const exact = units.find((u) => u.name.trim().toLowerCase() === needle);
  if (exact) return exact.id;
  const kg = units.find((u) => u.name.trim().toLowerCase() === 'kg');
  return kg?.id ?? units[0]?.id ?? 1;
}

export function selectDefaultRepetitionUnitId(units: readonly WgerUnitOption[]): number {
  const reps = units.find((u) => {
    const lower = u.name.trim().toLowerCase();
    return lower === 'repetitions' || lower === 'reps';
  });
  return reps?.id ?? units[0]?.id ?? 1;
}

function normalizeNutritionPlan(raw: Record<string, unknown>): WgerNutritionPlan {
  return {
    id: num(raw.id),
    description: str(raw.description, 'Nutrition Plan'),
    creationDate: str(raw.creation_date),
    goalEnergy: nullableNum(raw.goal_energy),
    goalProtein: nullableNum(raw.goal_protein),
    goalCarbohydrates: nullableNum(raw.goal_carbohydrates),
    goalFat: nullableNum(raw.goal_fat),
    goalFiber: nullableNum(raw.goal_fiber),
  };
}

function normalizeUnit(raw: Record<string, unknown>): WgerUnitOption {
  return { id: num(raw.id), name: str(raw.name, `Unit ${num(raw.id)}`) };
}

export class WgerApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: WgerApiClientOptions) {
    this.baseUrl = options.proxyBaseUrl.replace(/\/+$/u, '');
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  private async requestJson<T>(
    endpoint: string,
    init: {
      method?: 'GET' | 'POST' | 'PATCH';
      body?: Record<string, unknown>;
      userConfirmed?: boolean;
      signal?: AbortSignal;
    } = {},
  ): Promise<T> {
    const method = init.method ?? 'GET';
    const headers: Record<string, string> = { accept: 'application/json' };
    if (init.body !== undefined) headers['content-type'] = 'application/json';
    if (init.userConfirmed) headers[WGER_USER_CONFIRMED_HEADER] = 'true';

    const res = await this.fetchImpl(`${this.baseUrl}${endpoint}`, {
      method,
      headers,
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      signal: init.signal,
    });

    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      const errObj = asObj(payload);
      const msg =
        (typeof errObj.error === 'string' && errObj.error) ||
        (typeof errObj.detail === 'string' && errObj.detail) ||
        `wger API ${method} ${endpoint} failed (HTTP ${res.status}).`;
      throw new WgerApiError(msg, res.status, endpoint);
    }
    return payload as T;
  }

  async getUserProfile(signal?: AbortSignal): Promise<WgerUserProfile> {
    const raw = await this.requestJson<Record<string, unknown>>('/api/v2/userprofile/', { signal });
    return {
      username: str(raw.username, 'Athlete'),
      email: str(raw.email),
      weightUnit: str(raw.weight_unit, 'kg'),
      isTemporary: Boolean(raw.is_temporary),
    };
  }

  async listRoutines(signal?: AbortSignal): Promise<WgerRoutine[]> {
    const raw = await this.requestJson<unknown>('/api/v2/routine/?limit=50', { signal });
    return unwrapDrfResults(raw).map(normalizeRoutine);
  }

  async listSessions(signal?: AbortSignal): Promise<WgerWorkoutSession[]> {
    const raw = await this.requestJson<unknown>('/api/v2/workoutsession/?limit=30', { signal });
    return unwrapDrfResults(raw).map(normalizeSession);
  }

  async listWorkoutLogs(signal?: AbortSignal): Promise<WgerWorkoutLog[]> {
    const raw = await this.requestJson<unknown>('/api/v2/workoutlog/?limit=60', { signal });
    return unwrapDrfResults(raw).map(normalizeWorkoutLog);
  }

  async listExercises(signal?: AbortSignal): Promise<WgerExerciseInfo[]> {
    const raw = await this.requestJson<unknown>('/api/v2/exerciseinfo/?limit=40&language=2', {
      signal,
    });
    return unwrapDrfResults(raw).map(normalizeExerciseInfo);
  }

  async listWeightEntries(signal?: AbortSignal): Promise<WgerWeightEntry[]> {
    const raw = await this.requestJson<unknown>('/api/v2/weightentry/?limit=60', { signal });
    return unwrapDrfResults(raw).map(normalizeWeightEntry);
  }

  async listNutritionPlans(signal?: AbortSignal): Promise<WgerNutritionPlan[]> {
    const raw = await this.requestJson<unknown>('/api/v2/nutritionplan/?limit=20', { signal });
    return unwrapDrfResults(raw).map(normalizeNutritionPlan);
  }

  async listWeightUnits(signal?: AbortSignal): Promise<WgerUnitOption[]> {
    const raw = await this.requestJson<unknown>('/api/v2/setting-weightunit/', { signal });
    return unwrapDrfResults(raw).map(normalizeUnit);
  }

  async listRepetitionUnits(signal?: AbortSignal): Promise<WgerUnitOption[]> {
    const raw = await this.requestJson<unknown>('/api/v2/setting-repetitionunit/', { signal });
    return unwrapDrfResults(raw).map(normalizeUnit);
  }

  async fetchSnapshot(signal?: AbortSignal): Promise<WgerLiveSnapshot> {
    const [
      profile,
      routines,
      sessions,
      workoutLogs,
      exercises,
      weightEntries,
      nutritionPlans,
      weightUnits,
      repetitionUnits,
    ] = await Promise.all([
      this.getUserProfile(signal),
      this.listRoutines(signal),
      this.listSessions(signal).catch(() => []),
      this.listWorkoutLogs(signal).catch(() => []),
      this.listExercises(signal).catch(() => []),
      this.listWeightEntries(signal).catch(() => []),
      this.listNutritionPlans(signal).catch(() => []),
      this.listWeightUnits(signal).catch(() => [{ id: 1, name: 'kg' }]),
      this.listRepetitionUnits(signal).catch(() => [{ id: 1, name: 'Repetitions' }]),
    ]);
    return {
      fetchedAt: new Date().toISOString(),
      profile,
      routines,
      sessions,
      workoutLogs,
      exercises,
      weightEntries,
      nutritionPlans,
      weightUnits,
      repetitionUnits,
    };
  }

  async createWorkoutLog(
    input: {
      date: string;
      exercise: number;
      repetitions: number;
      weight: number;
      weightUnit: number;
      repetitionsUnit: number;
      routine?: number | null;
      notes?: string;
    },
    userConfirmed: boolean,
    signal?: AbortSignal,
  ): Promise<WgerWorkoutLog> {
    const body: Record<string, unknown> = {
      date: input.date,
      exercise: input.exercise,
      repetitions: input.repetitions,
      weight: input.weight,
      weight_unit: input.weightUnit,
      repetitions_unit: input.repetitionsUnit,
      ...(input.routine ? { routine: input.routine } : {}),
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    };
    const raw = await this.requestJson<Record<string, unknown>>('/api/v2/workoutlog/', {
      method: 'POST',
      body,
      userConfirmed,
      signal,
    });
    return normalizeWorkoutLog(raw);
  }

  async createWeightEntry(
    input: { date: string; weight: number },
    userConfirmed: boolean,
    signal?: AbortSignal,
  ): Promise<WgerWeightEntry> {
    const raw = await this.requestJson<Record<string, unknown>>('/api/v2/weightentry/', {
      method: 'POST',
      body: { date: input.date, weight: input.weight },
      userConfirmed,
      signal,
    });
    return normalizeWeightEntry(raw);
  }
}
