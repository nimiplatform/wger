import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActiveSessionView } from './components/ActiveSessionView';
import { AiCoachDrawer } from './components/AiCoachDrawer';
import { ExerciseLibraryView } from './components/ExerciseLibraryView';
import { ProgressBodyView } from './components/ProgressBodyView';
import { TopNav, type WgerTab } from './components/TopNav';
import { WorkoutsView } from './components/WorkoutsView';
import { attachWgerFitnessProvider } from './nimi/fitness-provider';
import { startPassiveNimiLifecycleObserver } from './nimi/runtime';
import { getAllExercises } from './wger/exerciseCatalog';
import {
  addBodyMetricEntry,
  addCustomExercise,
  addExerciseToActiveSession,
  addExerciseToRoutineDay,
  deleteBodyMetricEntry,
  deleteCustomExercise,
  deleteRoutine,
  deleteWorkoutSession,
  discardActiveSession,
  exportWgerStateJson,
  finishActiveSession,
  importWgerStateJson,
  loadWgerState,
  removeSlotFromRoutineDay,
  resetWgerState,
  saveWgerState,
  startFreestyleWorkoutSession,
  startRoutineWorkoutSession,
  subscribeWgerState,
  updateActiveSession,
  updateSettings,
  upsertRoutine,
} from './wger/storage';
import type {
  ActiveWorkoutSession,
  BodyMetricEntry,
  Exercise,
  Routine,
  RoutineDay,
  WeightUnit,
  WgerState,
} from './wger/types';

function resolveIsDark(pref: WgerState['settings']['themePreference']): boolean {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function App() {
  const [state, setState] = useState<WgerState>(() => loadWgerState());
  const stateRef = useRef<WgerState>(state);
  stateRef.current = state;

  const [activeTab, setActiveTab] = useState<WgerTab>(() =>
    state.activeSession ? 'session' : 'workouts',
  );
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() =>
    resolveIsDark(state.settings.themePreference),
  );

  const commitState = useCallback((updater: (prev: WgerState) => WgerState) => {
    setState((prev) => {
      const next = updater(prev);
      stateRef.current = next;
      saveWgerState(next);
      return next;
    });
  }, []);

  // Subscribe to external state notifications if any
  useEffect(() => {
    return subscribeWgerState((next) => {
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
    });
  }, []);

  // Passive `<nimi-shell>` lifecycle observer & cross-app `wger.fitness.v1` provider.
  // Never opens Nimi Center automatically and NEVER clears local workouts, routines,
  // active gym session, or body metrics on transient or manual disconnects.
  useEffect(() => {
    const detachLifecycle = startPassiveNimiLifecycleObserver();
    const detachProvider = attachWgerFitnessProvider({
      readState: () => stateRef.current,
    });
    return () => {
      detachProvider();
      detachLifecycle();
    };
  }, []);

  // Sync light/dark class on <html> respecting `surface_tone: auto`
  useEffect(() => {
    const applyTheme = () => {
      const dark = resolveIsDark(state.settings.themePreference);
      setIsDark(dark);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', dark);
      }
    };

    applyTheme();
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener?.('change', applyTheme);
    return () => mq.removeEventListener?.('change', applyTheme);
  }, [state.settings.themePreference]);

  const allExercises = useMemo(
    () => getAllExercises(state.customExercises),
    [state.customExercises],
  );

  const handleChangeUnit = (unit: WeightUnit) => {
    commitState((prev) => updateSettings(prev, { unit }));
  };

  const handleToggleTheme = () => {
    commitState((prev) =>
      updateSettings(prev, { themePreference: isDark ? 'light' : 'dark' }),
    );
  };

  const handleStartRoutineDay = (routine: Routine, day: RoutineDay) => {
    commitState((prev) => startRoutineWorkoutSession(prev, routine, day));
    setActiveTab('session');
  };

  const handleStartFreestyle = () => {
    commitState((prev) =>
      startFreestyleWorkoutSession(prev, ['ex-barbell-bench-press', 'ex-barbell-back-squat']),
    );
    setActiveTab('session');
  };

  const handleUpdateActiveSession = (
    updater: (session: ActiveWorkoutSession) => ActiveWorkoutSession,
  ) => {
    commitState((prev) => updateActiveSession(prev, updater));
  };

  const handleAddExerciseToSession = (exerciseId: string) => {
    commitState((prev) => addExerciseToActiveSession(prev, exerciseId));
    setActiveTab('session');
  };

  const handleFinishSession = () => {
    commitState((prev) => finishActiveSession(prev).state);
    setActiveTab('workouts');
  };

  const handleDiscardSession = () => {
    commitState((prev) => discardActiveSession(prev));
    setActiveTab('workouts');
  };

  const handleSaveRoutine = (routine: Routine) => {
    commitState((prev) => upsertRoutine(prev, routine));
  };

  const handleDeleteRoutine = (routineId: string) => {
    commitState((prev) => deleteRoutine(prev, routineId));
  };

  const handleAddSlotToDay = (
    routineId: string,
    dayId: string,
    slot: {
      readonly exerciseId: string;
      readonly sets: number;
      readonly reps: string;
      readonly targetWeightKg: number;
      readonly restSec: number;
    },
  ) => {
    commitState((prev) => addExerciseToRoutineDay(prev, routineId, dayId, slot));
  };

  const handleRemoveSlotFromDay = (routineId: string, dayId: string, slotId: string) => {
    commitState((prev) => removeSlotFromRoutineDay(prev, routineId, dayId, slotId));
  };

  const handleDeleteSession = (sessionId: string) => {
    commitState((prev) => deleteWorkoutSession(prev, sessionId));
  };

  const handleAddCustomExercise = (input: Omit<Exercise, 'id' | 'isCustom'>) => {
    commitState((prev) => addCustomExercise(prev, input).state);
  };

  const handleDeleteCustomExercise = (exerciseId: string) => {
    commitState((prev) => deleteCustomExercise(prev, exerciseId));
  };

  const handleAddMetric = (entry: Omit<BodyMetricEntry, 'id'>) => {
    commitState((prev) => addBodyMetricEntry(prev, entry));
  };

  const handleDeleteMetric = (entryId: string) => {
    commitState((prev) => deleteBodyMetricEntry(prev, entryId));
  };

  const handleExportBackup = () => {
    const json = exportWgerStateJson(stateRef.current);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wger-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (rawJson: string) => {
    const imported = importWgerStateJson(rawJson);
    commitState(() => imported);
  };

  const handleResetStarter = () => {
    const fresh = resetWgerState();
    stateRef.current = fresh;
    setState(fresh);
    setActiveTab('workouts');
  };

  return (
    <div className="min-h-screen bg-[var(--wger-canvas)] text-[var(--wger-text)]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hasActiveSession={state.activeSession !== null}
        activeSessionLabel={state.activeSession?.dayName}
        unit={state.settings.unit}
        onChangeUnit={handleChangeUnit}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        onOpenAiCoach={() => setAiDrawerOpen(true)}
      />

      <main className="mx-auto max-w-6xl px-4 py-6">
        {activeTab === 'session' && state.activeSession ? (
          <ActiveSessionView
            session={state.activeSession}
            historySessions={state.sessions}
            allExercises={allExercises}
            customExercises={state.customExercises}
            unit={state.settings.unit}
            autoStartRestTimer={state.settings.autoStartRestTimer}
            onUpdateSession={handleUpdateActiveSession}
            onAddExercise={handleAddExerciseToSession}
            onFinishSession={handleFinishSession}
            onDiscardSession={handleDiscardSession}
          />
        ) : activeTab === 'exercises' ? (
          <ExerciseLibraryView
            allExercises={allExercises}
            sessions={state.sessions}
            unit={state.settings.unit}
            hasActiveSession={state.activeSession !== null}
            onAddCustomExercise={handleAddCustomExercise}
            onDeleteCustomExercise={handleDeleteCustomExercise}
            onAddToActiveSession={handleAddExerciseToSession}
          />
        ) : activeTab === 'progress' ? (
          <ProgressBodyView
            sessions={state.sessions}
            bodyMetrics={state.bodyMetrics}
            unit={state.settings.unit}
            onAddMetric={handleAddMetric}
            onDeleteMetric={handleDeleteMetric}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onResetStarter={handleResetStarter}
          />
        ) : (
          <WorkoutsView
            routines={state.routines}
            sessions={state.sessions}
            allExercises={allExercises}
            customExercises={state.customExercises}
            unit={state.settings.unit}
            hasActiveSession={state.activeSession !== null}
            onResumeActiveSession={() => setActiveTab('session')}
            onStartRoutineDay={handleStartRoutineDay}
            onStartFreestyle={handleStartFreestyle}
            onCreateRoutine={handleSaveRoutine}
            onDeleteRoutine={handleDeleteRoutine}
            onAddSlotToDay={handleAddSlotToDay}
            onRemoveSlotFromDay={handleRemoveSlotFromDay}
            onDeleteSession={handleDeleteSession}
          />
        )}
      </main>

      <AiCoachDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        unit={state.settings.unit}
        allExercises={allExercises}
        sessions={state.sessions}
        onSaveRoutine={(routine) => {
          handleSaveRoutine(routine);
        }}
      />
    </div>
  );
}

export default App;
