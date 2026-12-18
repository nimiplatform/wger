import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Timer,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { findExerciseById } from '../wger/exerciseCatalog';
import {
  calculateSessionVolumeKg,
  computeHistoricalPrMap,
  countCompletedSets,
  createId,
  evaluateActiveSessionPrs,
  formatDurationMmSs,
  formatVolume,
  formatWeight,
  getPreviousExerciseSets,
  kgToUnit,
  unitToKg,
} from '../wger/strengthMath';
import type {
  ActiveWorkoutSession,
  Exercise,
  SessionImpression,
  WeightUnit,
  WorkoutSessionRecord,
} from '../wger/types';

export interface ActiveSessionViewProps {
  readonly session: ActiveWorkoutSession;
  readonly historySessions: readonly WorkoutSessionRecord[];
  readonly allExercises: readonly Exercise[];
  readonly customExercises: readonly Exercise[];
  readonly unit: WeightUnit;
  readonly autoStartRestTimer: boolean;
  readonly onUpdateSession: (
    updater: (prev: ActiveWorkoutSession) => ActiveWorkoutSession,
  ) => void;
  readonly onAddExercise: (exerciseId: string) => void;
  readonly onFinishSession: () => void;
  readonly onDiscardSession: () => void;
}

const REST_PRESETS = [60, 90, 120, 180] as const;

export function ActiveSessionView({
  session,
  historySessions,
  allExercises,
  customExercises,
  unit,
  autoStartRestTimer,
  onUpdateSession,
  onAddExercise,
  onFinishSession,
  onDiscardSession,
}: ActiveSessionViewProps) {
  const [elapsedSec, setElapsedSec] = useState<number>(() => {
    const startMs = Date.parse(session.startedAt);
    return Number.isFinite(startMs)
      ? Math.max(0, Math.floor((Date.now() - startMs) / 1000))
      : 0;
  });

  // Built-in Rest Timer state
  const [restTotalSec, setRestTotalSec] = useState<number>(90);
  const [restRemainingSec, setRestRemainingSec] = useState<number>(0);
  const [restRunning, setRestRunning] = useState<boolean>(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');

  // Elapsed workout clock
  useEffect(() => {
    const id = window.setInterval(() => {
      const startMs = Date.parse(session.startedAt);
      if (Number.isFinite(startMs)) {
        setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [session.startedAt]);

  // Rest countdown ticker
  useEffect(() => {
    if (!restRunning) return;
    const id = window.setInterval(() => {
      setRestRemainingSec((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRunning]);

  const historicalPrs = useMemo(
    () => computeHistoricalPrMap(historySessions),
    [historySessions],
  );

  const prEvaluation = useMemo(
    () => evaluateActiveSessionPrs(session.exercises, historicalPrs),
    [session.exercises, historicalPrs],
  );

  const totalVolumeKg = useMemo(
    () => calculateSessionVolumeKg(session.exercises),
    [session.exercises],
  );

  const completedSetsCount = useMemo(
    () => countCompletedSets(session.exercises),
    [session.exercises],
  );

  const totalSetsCount = useMemo(
    () => session.exercises.reduce((sum, ex) => sum + ex.sets.length, 0),
    [session.exercises],
  );

  const startRestCountdown = (seconds: number) => {
    const safe = Math.max(15, Math.min(600, Math.round(seconds)));
    setRestTotalSec(safe);
    setRestRemainingSec(safe);
    setRestRunning(true);
  };

  const adjustRest = (delta: number) => {
    setRestRemainingSec((prev) => {
      const next = Math.max(0, prev + delta);
      if (next > restTotalSec) setRestTotalSec(next);
      if (next === 0) setRestRunning(false);
      return next;
    });
  };

  const handleWeightChange = (exLogId: string, setId: string, rawVal: string) => {
    const parsed = Number.parseFloat(rawVal);
    const weightKg = Number.isFinite(parsed) && parsed >= 0 ? unitToKg(parsed, unit) : 0;
    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) =>
        ex.id !== exLogId
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, weightKg } : s)),
            },
      ),
    }));
  };

  const handleRepsChange = (exLogId: string, setId: string, rawVal: string) => {
    const parsed = Number.parseInt(rawVal, 10);
    const reps = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) =>
        ex.id !== exLogId
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, reps } : s)),
            },
      ),
    }));
  };

  const handleToggleSetCompleted = (exLogId: string, setId: string, restSec: number) => {
    const currentSet = session.exercises
      .find((ex) => ex.id === exLogId)
      ?.sets.find((s) => s.id === setId);
    const nextCompleted = !(currentSet?.completed ?? false);

    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) =>
        ex.id !== exLogId
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s) => {
                if (s.id !== setId) return s;
                return {
                  ...s,
                  completed: nextCompleted,
                  completedAt: nextCompleted ? new Date().toISOString() : undefined,
                };
              }),
            },
      ),
    }));

    if (nextCompleted && autoStartRestTimer) {
      startRestCountdown(restSec || 90);
    }
  };

  const handleAddSet = (exLogId: string) => {
    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exLogId) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              id: createId('set'),
              setNumber: ex.sets.length + 1,
              weightKg: last?.weightKg ?? 40,
              reps: last?.reps ?? 8,
              completed: false,
            },
          ],
        };
      }),
    }));
  };

  const handleRemoveSet = (exLogId: string, setId: string) => {
    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exLogId) return ex;
        const remaining = ex.sets
          .filter((s) => s.id !== setId)
          .map((s, i) => ({ ...s, setNumber: i + 1 }));
        return { ...ex, sets: remaining };
      }),
    }));
  };

  const handleRemoveExercise = (exLogId: string) => {
    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.filter((ex) => ex.id !== exLogId),
    }));
  };

  const handleImpression = (impression: SessionImpression) => {
    onUpdateSession((prev) => ({ ...prev, impression }));
  };

  const filteredPickerExercises = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return allExercises;
    return allExercises.filter(
      (ex) =>
        ex.name.toLowerCase().includes(q) ||
        ex.muscleGroup.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q),
    );
  }, [allExercises, pickerQuery]);

  const restPct =
    restTotalSec > 0 ? Math.min(100, Math.round((restRemainingSec / restTotalSec) * 100)) : 0;

  return (
    <div data-testid="active-session-view" className="space-y-5">
      {/* Live Gym Session Telemetry Header */}
      <div className="rounded-2xl border border-[var(--wger-primary)]/40 bg-[var(--wger-surface)] p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--wger-success-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--wger-success)]">
              <span className="h-2 w-2 rounded-full bg-[var(--wger-success)] animate-pulse" />
              Live Gym Session
            </div>
            <h1 className="mt-1.5 text-xl font-bold text-[var(--wger-text)]">
              {session.dayName}
            </h1>
            <p className="text-xs text-[var(--wger-muted)]">{session.routineName}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="discard-workout-btn"
              onClick={onDiscardSession}
              className="rounded-xl border border-[var(--wger-border)] px-3.5 py-2 text-sm font-semibold text-[var(--wger-muted)] transition-colors hover:border-[var(--wger-danger)] hover:text-[var(--wger-danger)]"
            >
              Discard
            </button>
            <button
              type="button"
              data-testid="finish-workout-btn"
              onClick={onFinishSession}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--wger-success)] px-4 py-2 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-90"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Finish &amp; Save Workout</span>
            </button>
          </div>
        </div>

        {/* Live Metric Tiles */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-[var(--wger-surface-muted)] px-3.5 py-2.5">
            <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--wger-muted)]">
              <Clock className="h-3.5 w-3.5" />
              Duration
            </div>
            <div
              data-testid="session-elapsed-time"
              className="mt-0.5 text-lg font-bold text-[var(--wger-text)] tabular-nums"
            >
              {formatDurationMmSs(elapsedSec)}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--wger-surface-muted)] px-3.5 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--wger-muted)]">
              Session Volume
            </div>
            <div
              data-testid="session-total-volume"
              className="mt-0.5 text-lg font-bold text-[var(--wger-primary)] tabular-nums"
            >
              {formatVolume(totalVolumeKg, unit)}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--wger-surface-muted)] px-3.5 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--wger-muted)]">
              Sets Completed
            </div>
            <div
              data-testid="session-completed-sets"
              className="mt-0.5 text-lg font-bold text-[var(--wger-text)] tabular-nums"
            >
              {completedSetsCount} / {totalSetsCount}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--wger-gold-soft)] px-3.5 py-2.5">
            <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--wger-gold)]">
              <Trophy className="h-3.5 w-3.5" />
              Live PRs Hit
            </div>
            <div
              data-testid="session-pr-count"
              className="mt-0.5 text-lg font-bold text-[var(--wger-gold)] tabular-nums"
            >
              {prEvaluation.prCount}
            </div>
          </div>
        </div>
      </div>

      {/* Built-in Interactive Rest Timer */}
      <section
        data-testid="rest-timer-panel"
        aria-label="Rest timer"
        className="rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--wger-accent-soft)] text-[var(--wger-accent)]">
              <Timer className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-[var(--wger-muted)]">
                Rest Timer {restRunning ? '· Counting Down' : restRemainingSec > 0 ? '· Paused' : '· Ready'}
              </div>
              <div
                data-testid="rest-timer-display"
                className="text-2xl font-extrabold tracking-tight text-[var(--wger-text)] tabular-nums"
              >
                {formatDurationMmSs(restRemainingSec)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {REST_PRESETS.map((sec) => (
              <button
                key={sec}
                type="button"
                data-testid={`rest-timer-preset-${sec}`}
                onClick={() => startRestCountdown(sec)}
                className="rounded-lg border border-[var(--wger-border)] bg-[var(--wger-surface-muted)] px-2.5 py-1 text-xs font-bold text-[var(--wger-text)] hover:border-[var(--wger-accent)]"
              >
                {sec}s
              </button>
            ))}

            <button
              type="button"
              onClick={() => adjustRest(-15)}
              className="rounded-lg border border-[var(--wger-border)] px-2 py-1 text-xs font-semibold text-[var(--wger-muted)] hover:text-[var(--wger-text)]"
            >
              -15s
            </button>
            <button
              type="button"
              onClick={() => adjustRest(15)}
              className="rounded-lg border border-[var(--wger-border)] px-2 py-1 text-xs font-semibold text-[var(--wger-muted)] hover:text-[var(--wger-text)]"
            >
              +15s
            </button>

            <button
              type="button"
              data-testid="rest-timer-pause-btn"
              onClick={() => {
                if (restRemainingSec === 0) {
                  startRestCountdown(restTotalSec || 90);
                } else {
                  setRestRunning((r) => !r);
                }
              }}
              className="flex items-center gap-1 rounded-lg bg-[var(--wger-primary)] px-3 py-1.5 text-xs font-bold text-[var(--wger-on-primary)]"
            >
              {restRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{restRunning ? 'Pause' : 'Start'}</span>
            </button>

            <button
              type="button"
              data-testid="rest-timer-skip-btn"
              onClick={() => {
                setRestRunning(false);
                setRestRemainingSec(0);
              }}
              className="flex items-center gap-1 rounded-lg border border-[var(--wger-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--wger-muted)] hover:text-[var(--wger-text)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--wger-surface-muted)]">
          <div
            className="h-full rounded-full bg-[var(--wger-accent)] transition-all duration-300"
            style={{ width: `${restPct}%` }}
          />
        </div>
      </section>

      {/* Exercise Set Tables */}
      <div className="space-y-4">
        {session.exercises.map((exLog) => {
          const exMeta = findExerciseById(exLog.exerciseId, customExercises);
          const prevSets = getPreviousExerciseSets(exLog.exerciseId, historySessions);
          const bestPr = historicalPrs.get(exLog.exerciseId);

          return (
            <section
              key={exLog.id}
              data-testid={`session-exercise-${exLog.exerciseId}`}
              className="overflow-hidden rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wger-border)] bg-[var(--wger-surface-muted)]/60 px-5 py-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-[var(--wger-text)]">
                      {exMeta?.name ?? exLog.exerciseId}
                    </h2>
                    <span className="rounded-md bg-[var(--wger-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--wger-muted)]">
                      {exMeta?.muscleGroup ?? 'Strength'} · {exMeta?.equipment ?? 'Barbell'}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-[var(--wger-muted)]">
                    <span>Target: {exLog.targetReps} reps</span>
                    <span>Rest: {exLog.restSec}s</span>
                    {bestPr && (
                      <span className="font-semibold text-[var(--wger-gold)] tabular-nums">
                        Historical Best 1RM: {formatWeight(bestPr.best1RmKg, unit)}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={`Remove ${exMeta?.name ?? 'exercise'} from session`}
                  onClick={() => handleRemoveExercise(exLog.id)}
                  className="rounded-lg p-1.5 text-[var(--wger-muted)] hover:bg-[var(--wger-danger-soft)] hover:text-[var(--wger-danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="overflow-x-auto px-4 py-3">
                <table className="w-full min-w-[540px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-[11px] font-bold uppercase tracking-wide text-[var(--wger-muted)]">
                      <th className="px-2 pb-2">Set</th>
                      <th className="px-2 pb-2">Previous</th>
                      <th className="px-2 pb-2">Weight ({unit})</th>
                      <th className="px-2 pb-2">Reps</th>
                      <th className="px-2 pb-2">Est. 1RM (Epley)</th>
                      <th className="px-2 pb-2 text-center">Done</th>
                      <th className="px-2 pb-2 text-right"> </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--wger-border)]/70">
                    {exLog.sets.map((setRow, idx) => {
                      const prevSet = prevSets[idx];
                      const evaluated = prEvaluation.bySetId.get(setRow.id);
                      const displayWeight = kgToUnit(setRow.weightKg, unit);
                      return (
                        <tr
                          key={setRow.id}
                          data-testid={`set-row-${exLog.exerciseId}-${idx}`}
                          className={
                            setRow.completed
                              ? 'bg-[var(--wger-success-soft)]/50'
                              : ''
                          }
                        >
                          <td className="px-2 py-2 font-bold text-[var(--wger-muted)] tabular-nums">
                            {setRow.setNumber}
                          </td>
                          <td className="px-2 py-2 text-xs text-[var(--wger-muted)] tabular-nums">
                            {prevSet
                              ? `${prevSet.weightKg > 0 ? formatWeight(prevSet.weightKg, unit) : 'BW'} × ${prevSet.reps}`
                              : '—'}
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              aria-label={`Set ${setRow.setNumber} weight in ${unit}`}
                              data-testid={`set-weight-input-${exLog.exerciseId}-${idx}`}
                              value={displayWeight}
                              onChange={(e) =>
                                handleWeightChange(exLog.id, setRow.id, e.target.value)
                              }
                              className="w-24 rounded-lg border border-[var(--wger-border)] bg-[var(--wger-surface)] px-2.5 py-1.5 text-sm font-semibold text-[var(--wger-text)] tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              aria-label={`Set ${setRow.setNumber} reps`}
                              data-testid={`set-reps-input-${exLog.exerciseId}-${idx}`}
                              value={setRow.reps}
                              onChange={(e) =>
                                handleRepsChange(exLog.id, setRow.id, e.target.value)
                              }
                              className="w-20 rounded-lg border border-[var(--wger-border)] bg-[var(--wger-surface)] px-2.5 py-1.5 text-sm font-semibold text-[var(--wger-text)] tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-2 tabular-nums">
                            <div className="flex items-center gap-1.5">
                              <span
                                data-testid={`set-epley-1rm-${exLog.exerciseId}-${idx}`}
                                className="text-xs font-semibold text-[var(--wger-text)]"
                              >
                                {evaluated && evaluated.epley1RmKg > 0
                                  ? formatWeight(evaluated.epley1RmKg, unit)
                                  : '—'}
                              </span>
                              {evaluated?.isPr && (
                                <span
                                  data-testid={`set-pr-badge-${exLog.exerciseId}-${idx}`}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-[var(--wger-gold-soft)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--wger-gold)]"
                                >
                                  <Trophy className="h-3 w-3" />
                                  PR
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              aria-pressed={setRow.completed}
                              aria-label={`Mark set ${setRow.setNumber} complete`}
                              data-testid={`set-check-btn-${exLog.exerciseId}-${idx}`}
                              onClick={() =>
                                handleToggleSetCompleted(exLog.id, setRow.id, exLog.restSec)
                              }
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                                setRow.completed
                                  ? 'border-[var(--wger-success)] bg-[var(--wger-success)] text-white'
                                  : 'border-[var(--wger-border)] bg-[var(--wger-surface)] text-[var(--wger-muted)] hover:border-[var(--wger-success)]'
                              }`}
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          </td>
                          <td className="px-2 py-2 text-right">
                            {exLog.sets.length > 1 && (
                              <button
                                type="button"
                                aria-label={`Delete set ${setRow.setNumber}`}
                                onClick={() => handleRemoveSet(exLog.id, setRow.id)}
                                className="rounded p-1 text-[var(--wger-muted)] hover:text-[var(--wger-danger)]"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="mt-2 flex items-center justify-between">
                  <button
                    type="button"
                    data-testid={`add-set-btn-${exLog.exerciseId}`}
                    onClick={() => handleAddSet(exLog.id)}
                    className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--wger-accent)] hover:bg-[var(--wger-accent-soft)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Set</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startRestCountdown(exLog.restSec)}
                    className="text-xs font-semibold text-[var(--wger-muted)] hover:text-[var(--wger-text)]"
                  >
                    Start {exLog.restSec}s Rest
                  </button>
                </div>
              </div>
            </section>
          );
        })}

        <button
          type="button"
          data-testid="add-exercise-to-session-btn"
          onClick={() => setPickerOpen(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--wger-border)] bg-[var(--wger-surface)] py-3.5 text-sm font-bold text-[var(--wger-accent)] transition-colors hover:border-[var(--wger-accent)]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Exercise to Active Session</span>
        </button>
      </div>

      {/* Session Impression & Notes */}
      <section className="rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--wger-text)]">
              Session Impression &amp; Notes
            </h3>
            <p className="text-xs text-[var(--wger-muted)]">
              Track readiness and technique cues for progressive overload review.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {(['good', 'neutral', 'bad'] as const).map((imp) => (
              <button
                key={imp}
                type="button"
                data-testid={`impression-btn-${imp}`}
                aria-pressed={session.impression === imp}
                onClick={() => handleImpression(imp)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition-colors ${
                  session.impression === imp
                    ? imp === 'good'
                      ? 'bg-[var(--wger-success)] text-white'
                      : imp === 'bad'
                        ? 'bg-[var(--wger-danger)] text-white'
                        : 'bg-[var(--wger-primary)] text-[var(--wger-on-primary)]'
                    : 'bg-[var(--wger-surface-muted)] text-[var(--wger-muted)]'
                }`}
              >
                {imp}
              </button>
            ))}
          </div>
        </div>
        <textarea
          data-testid="session-notes-input"
          rows={2}
          placeholder="How did bar speed, bracing, and recovery feel today?"
          value={session.notes}
          onChange={(e) =>
            onUpdateSession((prev) => ({ ...prev, notes: e.target.value }))
          }
          className="mt-3 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
        />
      </section>

      {/* Quick Exercise Picker Modal */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add exercise to active session"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--wger-text)]">
                Add Exercise to Workout
              </h2>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="rounded-lg p-1 text-[var(--wger-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--wger-muted)]" />
              <input
                type="text"
                placeholder="Search by exercise, muscle, or equipment..."
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                className="w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] py-2 pl-9 pr-3 text-sm text-[var(--wger-text)]"
              />
            </div>
            <div className="mt-3 max-h-72 divide-y divide-[var(--wger-border)] overflow-y-auto rounded-xl border border-[var(--wger-border)]">
              {filteredPickerExercises.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    onAddExercise(ex.id);
                    setPickerOpen(false);
                    setPickerQuery('');
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-[var(--wger-surface-muted)]"
                >
                  <div>
                    <div className="font-semibold text-[var(--wger-text)]">{ex.name}</div>
                    <div className="text-xs text-[var(--wger-muted)]">
                      {ex.muscleGroup} · {ex.equipment}
                    </div>
                  </div>
                  <Plus className="h-4 w-4 text-[var(--wger-accent)]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
