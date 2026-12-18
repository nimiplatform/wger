import { MUSCLE_GROUPS } from './exerciseCatalog';
import type {
  ActiveExerciseLog,
  BodyMetricEntry,
  LoggedSet,
  MuscleGroup,
  WeightUnit,
  WorkoutSessionRecord,
} from './types';

export const KG_TO_LB = 2.2046226218;
export const CM_TO_IN = 0.3937007874;

let idCounter = 0;

export function createId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function getTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m! - 1 &&
    dt.getUTCDate() === d
  );
}

export function addDaysToIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = Date.UTC(y1!, (m1 ?? 1) - 1, d1 ?? 1);
  const t2 = Date.UTC(y2!, (m2 ?? 1) - 1, d2 ?? 1);
  return Math.round((t2 - t1) / 86_400_000);
}

export function roundToStep(value: number, step: number = 0.5): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value / step) * step;
}

export function kgToUnit(weightKg: number, unit: WeightUnit): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 0;
  if (unit === 'kg') {
    return Math.round(weightKg * 10) / 10;
  }
  return Math.round(weightKg * KG_TO_LB * 10) / 10;
}

export function unitToKg(displayWeight: number, unit: WeightUnit): number {
  if (!Number.isFinite(displayWeight) || displayWeight <= 0) return 0;
  if (unit === 'kg') {
    return Math.round(displayWeight * 100) / 100;
  }
  return Math.round((displayWeight / KG_TO_LB) * 100) / 100;
}

export function formatWeight(weightKg: number, unit: WeightUnit): string {
  const converted = kgToUnit(weightKg, unit);
  const formatted = Number.isInteger(converted)
    ? String(converted)
    : converted.toFixed(1).replace(/\.0$/, '');
  return `${formatted} ${unit}`;
}

export function formatVolume(volumeKg: number, unit: WeightUnit): string {
  const raw = unit === 'kg' ? volumeKg : volumeKg * KG_TO_LB;
  const rounded = Math.round(Math.max(0, raw));
  return `${rounded.toLocaleString('en-US')} ${unit}`;
}

export function formatLength(cm: number, unit: WeightUnit): string {
  if (unit === 'kg') {
    return `${(Math.round(cm * 10) / 10).toFixed(1).replace(/\.0$/, '')} cm`;
  }
  const inches = Math.round(cm * CM_TO_IN * 10) / 10;
  return `${inches.toFixed(1).replace(/\.0$/, '')} in`;
}

export function formatDurationMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Epley 1RM formula:
 * - reps <= 0 or weightKg <= 0 => 0
 * - reps === 1 => weightKg
 * - reps > 1 => weightKg * (1 + reps / 30)
 */
export function calculateEpley1Rm(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) {
    return 0;
  }
  const cleanReps = Math.min(36, Math.max(1, Math.round(reps)));
  const raw = cleanReps === 1 ? weightKg : weightKg * (1 + cleanReps / 30);
  return Math.round(raw * 10) / 10;
}

export function calculateSetVolumeKg(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) {
    return 0;
  }
  return Math.round(weightKg * Math.round(reps) * 10) / 10;
}

export function calculateExerciseVolumeKg(sets: readonly LoggedSet[]): number {
  let total = 0;
  for (const s of sets) {
    if (!s.completed) continue;
    total += calculateSetVolumeKg(s.weightKg, s.reps);
  }
  return Math.round(total * 10) / 10;
}

export function calculateSessionVolumeKg(
  exercises: readonly { readonly sets: readonly LoggedSet[] }[],
): number {
  let total = 0;
  for (const ex of exercises) {
    total += calculateExerciseVolumeKg(ex.sets);
  }
  return Math.round(total * 10) / 10;
}

export function countCompletedSets(
  exercises: readonly { readonly sets: readonly LoggedSet[] }[],
): number {
  let count = 0;
  for (const ex of exercises) {
    for (const s of ex.sets) {
      if (s.completed) count += 1;
    }
  }
  return count;
}

export interface ExercisePrRecord {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly muscleGroup: MuscleGroup;
  readonly best1RmKg: number;
  readonly bestWeightKg: number;
  readonly bestReps: number;
  readonly bestSetVolumeKg: number;
  readonly achievedDate: string;
}

export function computeHistoricalPrMap(
  sessions: readonly WorkoutSessionRecord[],
): Map<string, ExercisePrRecord> {
  const map = new Map<string, ExercisePrRecord>();
  // Walk chronologically so earliest/latest tie handling is deterministic
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date));

  for (const session of ordered) {
    for (const ex of session.exercises) {
      for (const s of ex.sets) {
        if (!s.completed || s.weightKg <= 0 || s.reps <= 0) continue;
        const est1Rm = calculateEpley1Rm(s.weightKg, s.reps);
        const setVol = calculateSetVolumeKg(s.weightKg, s.reps);
        const existing = map.get(ex.exerciseId);

        if (!existing || est1Rm > existing.best1RmKg + 0.01) {
          map.set(ex.exerciseId, {
            exerciseId: ex.exerciseId,
            exerciseName: ex.exerciseName,
            muscleGroup: ex.muscleGroup,
            best1RmKg: est1Rm,
            bestWeightKg: s.weightKg,
            bestReps: s.reps,
            bestSetVolumeKg: Math.max(setVol, existing?.bestSetVolumeKg ?? 0),
            achievedDate: session.date,
          });
        } else if (setVol > existing.bestSetVolumeKg) {
          map.set(ex.exerciseId, {
            ...existing,
            bestSetVolumeKg: setVol,
          });
        }
      }
    }
  }

  return map;
}

export function isNewPersonalRecord(
  epley1RmKg: number,
  historicalBest1RmKg: number,
  options: { readonly includeFirstRecord?: boolean } = {},
): boolean {
  if (!Number.isFinite(epley1RmKg) || epley1RmKg <= 0) return false;
  if (historicalBest1RmKg <= 0) {
    return options.includeFirstRecord === true;
  }
  return epley1RmKg > historicalBest1RmKg + 0.05;
}

export interface EvaluatedSetStatus {
  readonly setId: string;
  readonly epley1RmKg: number;
  readonly volumeKg: number;
  readonly isPr: boolean;
}

/**
 * Evaluates all sets in an active session against historical PR baselines.
 * Tracks intra-session progressive peaks so only strictly improving PR sets earn a badge.
 */
export function evaluateActiveSessionPrs(
  exercises: readonly ActiveExerciseLog[],
  historicalPrs: ReadonlyMap<string, ExercisePrRecord>,
): {
  readonly bySetId: ReadonlyMap<string, EvaluatedSetStatus>;
  readonly prCount: number;
} {
  const bySetId = new Map<string, EvaluatedSetStatus>();
  let prCount = 0;

  for (const ex of exercises) {
    let runningBest = historicalPrs.get(ex.exerciseId)?.best1RmKg ?? 0;

    for (const s of ex.sets) {
      const epley1RmKg = calculateEpley1Rm(s.weightKg, s.reps);
      const volumeKg = calculateSetVolumeKg(s.weightKg, s.reps);
      const isPr =
        s.completed &&
        isNewPersonalRecord(epley1RmKg, runningBest);

      if (isPr) {
        runningBest = epley1RmKg;
        prCount += 1;
      }

      bySetId.set(s.id, {
        setId: s.id,
        epley1RmKg,
        volumeKg,
        isPr,
      });
    }
  }

  return { bySetId, prCount };
}

export function estimateWorkoutCalories(input: {
  readonly durationMinutes: number;
  readonly completedSets: number;
  readonly totalVolumeKg: number;
  readonly bodyWeightKg?: number;
}): number {
  const duration = Math.max(1, input.durationMinutes);
  const bw = input.bodyWeightKg && input.bodyWeightKg > 30 ? input.bodyWeightKg : 78;
  // Strength training ranges from ~3.8 MET (light) to ~6.5 MET (intense compound lifting)
  const setsPerMin = input.completedSets / duration;
  const volumeFactor = Math.min(1.4, input.totalVolumeKg / Math.max(1, bw * 120));
  const met = Math.min(6.8, Math.max(3.6, 3.8 + setsPerMin * 2.4 + volumeFactor));
  return Math.round(met * bw * (duration / 60));
}

export interface WeeklyVolumePoint {
  readonly weekStartIso: string;
  readonly weekLabel: string;
  readonly totalVolumeKg: number;
  readonly sessionCount: number;
  readonly totalSets: number;
}

export function computeWeeklyVolumeSeries(
  sessions: readonly WorkoutSessionRecord[],
  todayIso: string = getTodayIso(),
  weeks: number = 6,
): WeeklyVolumePoint[] {
  const points: WeeklyVolumePoint[] = [];
  const safeWeeks = Math.max(1, Math.min(16, weeks));

  // Align end of latest bucket to todayIso in 7-day rolling windows ending today
  for (let i = safeWeeks - 1; i >= 0; i -= 1) {
    const endIso = addDaysToIso(todayIso, -i * 7);
    const startIso = addDaysToIso(endIso, -6);
    let totalVolumeKg = 0;
    let sessionCount = 0;
    let totalSets = 0;

    for (const s of sessions) {
      if (s.date >= startIso && s.date <= endIso) {
        totalVolumeKg += s.totalVolumeKg;
        sessionCount += 1;
        totalSets += s.completedSets;
      }
    }

    const [, mm, dd] = startIso.split('-');
    points.push({
      weekStartIso: startIso,
      weekLabel: i === 0 ? 'This wk' : `${Number(mm)}/${Number(dd)}`,
      totalVolumeKg: Math.round(totalVolumeKg),
      sessionCount,
      totalSets,
    });
  }

  return points;
}

export interface MuscleBalanceItem {
  readonly muscleGroup: MuscleGroup;
  readonly completedSets: number;
  readonly totalVolumeKg: number;
  readonly sharePct: number;
  readonly status: 'balanced' | 'high' | 'low';
}

export function computeMuscleBalanceSummary(
  sessions: readonly WorkoutSessionRecord[],
  todayIso: string = getTodayIso(),
  windowDays: number = 30,
): MuscleBalanceItem[] {
  const cutoffIso = addDaysToIso(todayIso, -Math.max(1, windowDays));
  const counts = new Map<MuscleGroup, { sets: number; volumeKg: number }>();
  for (const g of MUSCLE_GROUPS) {
    counts.set(g, { sets: 0, volumeKg: 0 });
  }

  let totalSetsAll = 0;
  for (const session of sessions) {
    if (session.date < cutoffIso) continue;
    for (const ex of session.exercises) {
      const bucket = counts.get(ex.muscleGroup);
      if (!bucket) continue;
      for (const s of ex.sets) {
        if (!s.completed) continue;
        bucket.sets += 1;
        bucket.volumeKg += calculateSetVolumeKg(s.weightKg, s.reps);
        totalSetsAll += 1;
      }
    }
  }

  return MUSCLE_GROUPS.map((muscleGroup) => {
    const bucket = counts.get(muscleGroup)!;
    const sharePct =
      totalSetsAll > 0 ? Math.round((bucket.sets / totalSetsAll) * 1000) / 10 : 0;
    const status: MuscleBalanceItem['status'] =
      sharePct >= 26 ? 'high' : sharePct < 9 ? 'low' : 'balanced';

    return {
      muscleGroup,
      completedSets: bucket.sets,
      totalVolumeKg: Math.round(bucket.volumeKg),
      sharePct,
      status,
    };
  });
}

export interface WeightTrendStats {
  readonly entries: readonly BodyMetricEntry[];
  readonly latestKg: number | null;
  readonly startKg: number | null;
  readonly deltaKg: number | null;
  readonly minKg: number | null;
  readonly maxKg: number | null;
  readonly avgKg: number | null;
}

export function computeWeightTrendStats(
  bodyMetrics: readonly BodyMetricEntry[],
  todayIso: string = getTodayIso(),
  windowDays: number = 30,
): WeightTrendStats {
  const cutoffIso = addDaysToIso(todayIso, -Math.max(1, windowDays));
  const sorted = [...bodyMetrics]
    .filter((entry) => entry.date >= cutoffIso && entry.weightKg > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (sorted.length === 0) {
    return {
      entries: [],
      latestKg: null,
      startKg: null,
      deltaKg: null,
      minKg: null,
      maxKg: null,
      avgKg: null,
    };
  }

  const weights = sorted.map((e) => e.weightKg);
  const startKg = weights[0]!;
  const latestKg = weights[weights.length - 1]!;
  const minKg = Math.min(...weights);
  const maxKg = Math.max(...weights);
  const avgKg =
    Math.round((weights.reduce((acc, w) => acc + w, 0) / weights.length) * 10) / 10;
  const deltaKg = Math.round((latestKg - startKg) * 10) / 10;

  return {
    entries: sorted,
    latestKg,
    startKg,
    deltaKg,
    minKg,
    maxKg,
    avgKg,
  };
}

export function getPreviousExerciseSets(
  exerciseId: string,
  sessions: readonly WorkoutSessionRecord[],
): readonly LoggedSet[] {
  const ordered = [...sessions].sort((a, b) => b.date.localeCompare(a.date));
  for (const session of ordered) {
    const found = session.exercises.find((e) => e.exerciseId === exerciseId);
    if (found && found.sets.length > 0) {
      return found.sets.filter((s) => s.completed);
    }
  }
  return [];
}

export function parseDefaultReps(repsText: string): number {
  const match = repsText.match(/\d+/);
  if (!match) return 8;
  const parsed = Number.parseInt(match[0], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 8;
}
