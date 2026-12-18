import { describe, expect, it } from 'vitest';
import {
  BUILTIN_EXERCISES,
  EQUIPMENT_TYPES,
  MUSCLE_GROUPS,
} from '../exerciseCatalog';
import { createStarterWgerState } from '../starterData';
import {
  calculateEpley1Rm,
  calculateSessionVolumeKg,
  calculateSetVolumeKg,
  computeHistoricalPrMap,
  computeMuscleBalanceSummary,
  computeWeeklyVolumeSeries,
  computeWeightTrendStats,
  estimateWorkoutCalories,
  evaluateActiveSessionPrs,
  formatVolume,
  formatWeight,
  isNewPersonalRecord,
  kgToUnit,
  unitToKg,
} from '../strengthMath';
import type { ActiveExerciseLog } from '../types';

const FIXED_TODAY = '2026-05-15';

describe('wger strength math, PR detection & offline catalog', () => {
  it('computes Epley 1RM accurately across edge cases and rep ranges', () => {
    expect(calculateEpley1Rm(0, 5)).toBe(0);
    expect(calculateEpley1Rm(100, 0)).toBe(0);
    expect(calculateEpley1Rm(-20, 8)).toBe(0);
    expect(calculateEpley1Rm(100, 1)).toBe(100);
    // 100 * (1 + 5/30) = 116.666... -> 116.7
    expect(calculateEpley1Rm(100, 5)).toBe(116.7);
    // 80 * (1 + 10/30) = 106.666... -> 106.7
    expect(calculateEpley1Rm(80, 10)).toBe(106.7);
    // 82.5 * (1 + 8/30) = 104.5
    expect(calculateEpley1Rm(82.5, 8)).toBe(104.5);
  });

  it('converts accurately between kg and lb and formats weights & volumes', () => {
    expect(kgToUnit(100, 'kg')).toBe(100);
    expect(kgToUnit(100, 'lb')).toBeCloseTo(220.5, 1);
    expect(unitToKg(220.46, 'lb')).toBeCloseTo(100, 1);
    expect(formatWeight(82.5, 'kg')).toBe('82.5 kg');
    expect(formatWeight(100, 'lb')).toBe('220.5 lb');
    expect(formatVolume(5000, 'kg')).toBe('5,000 kg');
    expect(formatVolume(5000, 'lb')).toBe('11,023 lb');
  });

  it('counts only completed sets in session volume calculation', () => {
    expect(calculateSetVolumeKg(100, 5)).toBe(500);
    expect(calculateSetVolumeKg(0, 10)).toBe(0);

    const exercises: ActiveExerciseLog[] = [
      {
        id: 'aex-1',
        exerciseId: 'ex-barbell-bench-press',
        restSec: 120,
        targetReps: '5',
        sets: [
          { id: 's1', setNumber: 1, weightKg: 80, reps: 8, completed: true },
          { id: 's2', setNumber: 2, weightKg: 85, reps: 6, completed: true },
          { id: 's3', setNumber: 3, weightKg: 90, reps: 5, completed: false },
        ],
      },
    ];
    // 80*8 + 85*6 = 640 + 510 = 1150 (unchecked 90*5 excluded)
    expect(calculateSessionVolumeKg(exercises)).toBe(1150);
  });

  it('detects Personal Records against historical baselines and tracks intra-session progression', () => {
    const state = createStarterWgerState(FIXED_TODAY);
    const prMap = computeHistoricalPrMap(state.sessions);
    const benchPr = prMap.get('ex-barbell-bench-press');
    expect(benchPr).toBeDefined();
    // Starter max bench is 82.5 kg x 8 => 104.5 kg 1RM
    expect(benchPr!.best1RmKg).toBe(104.5);

    expect(isNewPersonalRecord(104.5, 104.5)).toBe(false);
    expect(isNewPersonalRecord(108.0, 104.5)).toBe(true);
    expect(isNewPersonalRecord(90, 0)).toBe(false);
    expect(isNewPersonalRecord(90, 0, { includeFirstRecord: true })).toBe(true);

    const liveExercises: ActiveExerciseLog[] = [
      {
        id: 'aex-bench',
        exerciseId: 'ex-barbell-bench-press',
        restSec: 150,
        targetReps: '5',
        sets: [
          // 80 x 5 = 93.3 kg -> not a PR
          { id: 'set-1', setNumber: 1, weightKg: 80, reps: 5, completed: true },
          // 95 x 5 = 110.8 kg -> beats 104.5 -> PR!
          { id: 'set-2', setNumber: 2, weightKg: 95, reps: 5, completed: true },
          // 95 x 4 = 107.7 kg -> lower than set-2 peak 110.8 -> NOT a second PR
          { id: 'set-3', setNumber: 3, weightKg: 95, reps: 4, completed: true },
          // 100 x 5 = 116.7 kg -> beats 110.8 -> second PR!
          { id: 'set-4', setNumber: 4, weightKg: 100, reps: 5, completed: true },
          // Unchecked heavy set -> NOT a PR yet
          { id: 'set-5', setNumber: 5, weightKg: 120, reps: 5, completed: false },
        ],
      },
    ];

    const evaluated = evaluateActiveSessionPrs(liveExercises, prMap);
    expect(evaluated.prCount).toBe(2);
    expect(evaluated.bySetId.get('set-1')?.isPr).toBe(false);
    expect(evaluated.bySetId.get('set-2')?.isPr).toBe(true);
    expect(evaluated.bySetId.get('set-3')?.isPr).toBe(false);
    expect(evaluated.bySetId.get('set-4')?.isPr).toBe(true);
    expect(evaluated.bySetId.get('set-5')?.isPr).toBe(false);
  });

  it('aggregates weekly training volume, muscle-group balance, weight trends, and calories', () => {
    const state = createStarterWgerState(FIXED_TODAY);
    const weekly = computeWeeklyVolumeSeries(state.sessions, FIXED_TODAY, 6);
    expect(weekly).toHaveLength(6);
    expect(weekly.some((w) => w.totalVolumeKg > 10_000)).toBe(true);

    const balance = computeMuscleBalanceSummary(state.sessions, FIXED_TODAY, 30);
    expect(balance).toHaveLength(MUSCLE_GROUPS.length);
    const totalShare = balance.reduce((sum, item) => sum + item.sharePct, 0);
    expect(totalShare).toBeGreaterThan(99);
    expect(totalShare).toBeLessThanOrEqual(101);

    const weightStats = computeWeightTrendStats(state.bodyMetrics, FIXED_TODAY, 35);
    expect(weightStats.entries.length).toBeGreaterThanOrEqual(10);
    expect(weightStats.latestKg).toBe(78.1);
    expect(weightStats.deltaKg).toBeLessThan(0);

    const kcal = estimateWorkoutCalories({
      durationMinutes: 55,
      completedSets: 16,
      totalVolumeKg: 8500,
      bodyWeightKg: 78,
    });
    expect(kcal).toBeGreaterThan(250);
    expect(kcal).toBeLessThan(650);
  });

  it('ships a curated offline catalog of 45+ exercises spanning all muscles and equipment', () => {
    expect(BUILTIN_EXERCISES.length).toBeGreaterThanOrEqual(45);
    for (const group of MUSCLE_GROUPS) {
      expect(BUILTIN_EXERCISES.some((e) => e.muscleGroup === group)).toBe(true);
    }
    for (const eq of EQUIPMENT_TYPES) {
      expect(BUILTIN_EXERCISES.some((e) => e.equipment === eq)).toBe(true);
    }
    for (const ex of BUILTIN_EXERCISES) {
      expect(ex.formCues.length).toBeGreaterThanOrEqual(2);
    }
  });
});
