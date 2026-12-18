export type WeightUnit = 'kg' | 'lb';

export type MuscleGroup = 'Chest' | 'Back' | 'Shoulders' | 'Legs' | 'Arms' | 'Core';

export type EquipmentType =
  | 'Barbell'
  | 'Dumbbell'
  | 'Bodyweight'
  | 'Cable'
  | 'Kettlebell'
  | 'Machine';

export type ExerciseMechanics = 'Compound' | 'Isolation' | 'Mobility';

export type SessionImpression = 'good' | 'neutral' | 'bad';

export type ThemePreference = 'auto' | 'light' | 'dark';

export interface Exercise {
  readonly id: string;
  readonly name: string;
  readonly muscleGroup: MuscleGroup;
  readonly secondaryMuscles: readonly MuscleGroup[];
  readonly equipment: EquipmentType;
  readonly mechanics: ExerciseMechanics;
  readonly defaultRestSec: number;
  readonly formCues: readonly string[];
  readonly isCustom?: boolean;
}

export interface RoutineExerciseSlot {
  readonly id: string;
  readonly exerciseId: string;
  readonly sets: number;
  readonly reps: string; // e.g. "5", "8-10", "12"
  readonly targetWeightKg: number;
  readonly restSec: number;
  readonly note?: string;
}

export interface RoutineDay {
  readonly id: string;
  readonly name: string; // e.g. "Push A — Chest & Shoulders"
  readonly focus: string;
  readonly slots: readonly RoutineExerciseSlot[];
}

export interface Routine {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly daysPerWeek: number;
  readonly source: 'starter' | 'user' | 'ai-coach';
  readonly createdAt: string;
  readonly days: readonly RoutineDay[];
}

export interface LoggedSet {
  readonly id: string;
  readonly setNumber: number;
  readonly weightKg: number;
  readonly reps: number;
  readonly rpe?: number;
  readonly completed: boolean;
  readonly completedAt?: string;
  readonly isPr?: boolean;
}

export interface ActiveExerciseLog {
  readonly id: string;
  readonly exerciseId: string;
  readonly restSec: number;
  readonly targetReps: string;
  readonly sets: readonly LoggedSet[];
}

export interface ActiveWorkoutSession {
  readonly id: string;
  readonly routineId: string | null;
  readonly routineName: string;
  readonly dayId: string | null;
  readonly dayName: string;
  readonly startedAt: string;
  readonly exercises: readonly ActiveExerciseLog[];
  readonly impression: SessionImpression;
  readonly notes: string;
}

export interface CompletedExerciseLog {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly muscleGroup: MuscleGroup;
  readonly equipment: EquipmentType;
  readonly sets: readonly LoggedSet[];
}

export interface WorkoutSessionRecord {
  readonly id: string;
  readonly date: string; // YYYY-MM-DD
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly durationMinutes: number;
  readonly routineId: string | null;
  readonly routineName: string;
  readonly dayName: string;
  readonly exercises: readonly CompletedExerciseLog[];
  readonly totalVolumeKg: number;
  readonly completedSets: number;
  readonly prCount: number;
  readonly estimatedCalories: number;
  readonly impression: SessionImpression;
  readonly notes: string;
}

export interface BodyMetricEntry {
  readonly id: string;
  readonly date: string; // YYYY-MM-DD
  readonly weightKg: number;
  readonly bodyFatPct?: number;
  readonly waistCm?: number;
  readonly chestCm?: number;
  readonly bicepsCm?: number;
  readonly thighsCm?: number;
  readonly notes?: string;
}

export interface UserSettings {
  readonly unit: WeightUnit;
  readonly defaultRestSec: number;
  readonly autoStartRestTimer: boolean;
  readonly themePreference: ThemePreference;
}

export interface WgerState {
  readonly schemaVersion: 1;
  readonly settings: UserSettings;
  readonly customExercises: readonly Exercise[];
  readonly routines: readonly Routine[];
  readonly activeSession: ActiveWorkoutSession | null;
  readonly sessions: readonly WorkoutSessionRecord[];
  readonly bodyMetrics: readonly BodyMetricEntry[];
}
