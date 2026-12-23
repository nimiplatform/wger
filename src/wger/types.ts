export interface WgerUserProfile {
  readonly username: string;
  readonly email: string;
  readonly weightUnit: string;
  readonly isTemporary: boolean;
}

export interface WgerRoutine {
  readonly id: number;
  readonly name: string;
  readonly description: string;
  readonly start: string | null;
  readonly end: string | null;
  readonly fitInWeek: boolean;
  readonly created: string;
}

export interface WgerWorkoutSession {
  readonly id: string;
  readonly routine: number | null;
  readonly day: number | null;
  readonly notes: string;
  readonly impression: number;
  readonly datetimeStart: string | null;
  readonly datetimeEnd: string | null;
}

export interface WgerWorkoutLog {
  readonly id: string;
  readonly date: string;
  readonly session: string | null;
  readonly routine: number | null;
  readonly exercise: number;
  readonly repetitions: number | null;
  readonly repetitionsUnit: number | null;
  readonly weight: number | null;
  readonly weightUnit: number | null;
  readonly rir: string | null;
  readonly notes: string;
}

export interface WgerExerciseInfo {
  readonly id: number;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly muscles: readonly string[];
  readonly equipment: readonly string[];
}

export interface WgerWeightEntry {
  readonly id: string;
  readonly date: string;
  readonly weight: number;
}

export interface WgerNutritionPlan {
  readonly id: number;
  readonly description: string;
  readonly creationDate: string;
  readonly goalEnergy: number | null;
  readonly goalProtein: number | null;
  readonly goalCarbohydrates: number | null;
  readonly goalFat: number | null;
  readonly goalFiber: number | null;
}

export interface WgerUnitOption {
  readonly id: number;
  readonly name: string;
}

export interface WgerLiveSnapshot {
  readonly fetchedAt: string;
  readonly profile: WgerUserProfile;
  readonly routines: readonly WgerRoutine[];
  readonly sessions: readonly WgerWorkoutSession[];
  readonly workoutLogs: readonly WgerWorkoutLog[];
  readonly exercises: readonly WgerExerciseInfo[];
  readonly weightEntries: readonly WgerWeightEntry[];
  readonly nutritionPlans: readonly WgerNutritionPlan[];
  readonly weightUnits: readonly WgerUnitOption[];
  readonly repetitionUnits: readonly WgerUnitOption[];
}

export interface WgerConnectionInfo {
  readonly serverUrl: string;
  readonly serverOrigin: string;
  readonly label: string;
  readonly hasApiToken: true;
  readonly updatedAt: string;
  readonly sessionOnly: boolean;
  readonly proxyBaseUrl: string;
}

export interface WgerReconnectHint {
  readonly serverUrl: string;
  readonly label: string;
  readonly reason: 'legacy-plaintext-purged' | 'encryption-unavailable' | 'session-only-reconnect';
}

export interface WgerConnectionTestResult {
  readonly ok: boolean;
  readonly statusCode: number;
  readonly serverUrl?: string;
  readonly serverOrigin?: string;
  readonly profile?: WgerUserProfile;
  readonly error?: string;
}

export interface WgerHostBridge {
  readonly getConnection: () => Promise<WgerConnectionInfo | null>;
  readonly getReconnectHint: () => Promise<WgerReconnectHint | null>;
  readonly testConnection: (input: {
    serverUrl: string;
    apiToken: string;
  }) => Promise<WgerConnectionTestResult>;
  readonly saveConnection: (input: {
    serverUrl: string;
    apiToken: string;
    label?: string;
  }) => Promise<WgerConnectionInfo>;
  readonly disconnect: () => Promise<{ ok: boolean }>;
}
