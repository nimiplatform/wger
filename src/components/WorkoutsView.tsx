import { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { findExerciseById } from '../wger/exerciseCatalog';
import {
  calculateEpley1Rm,
  createId,
  formatVolume,
  formatWeight,
  unitToKg,
} from '../wger/strengthMath';
import type {
  Exercise,
  Routine,
  RoutineDay,
  WeightUnit,
  WorkoutSessionRecord,
} from '../wger/types';

export interface WorkoutsViewProps {
  readonly routines: readonly Routine[];
  readonly sessions: readonly WorkoutSessionRecord[];
  readonly allExercises: readonly Exercise[];
  readonly customExercises: readonly Exercise[];
  readonly unit: WeightUnit;
  readonly hasActiveSession: boolean;
  readonly onResumeActiveSession: () => void;
  readonly onStartRoutineDay: (routine: Routine, day: RoutineDay) => void;
  readonly onStartFreestyle: () => void;
  readonly onCreateRoutine: (routine: Routine) => void;
  readonly onDeleteRoutine: (routineId: string) => void;
  readonly onAddSlotToDay: (
    routineId: string,
    dayId: string,
    slot: {
      readonly exerciseId: string;
      readonly sets: number;
      readonly reps: string;
      readonly targetWeightKg: number;
      readonly restSec: number;
    },
  ) => void;
  readonly onRemoveSlotFromDay: (routineId: string, dayId: string, slotId: string) => void;
  readonly onDeleteSession: (sessionId: string) => void;
}

export function WorkoutsView({
  routines,
  sessions,
  allExercises,
  customExercises,
  unit,
  hasActiveSession,
  onResumeActiveSession,
  onStartRoutineDay,
  onStartFreestyle,
  onCreateRoutine,
  onDeleteRoutine,
  onAddSlotToDay,
  onRemoveSlotFromDay,
  onDeleteSession,
}: WorkoutsViewProps) {
  const [subTab, setSubTab] = useState<'routines' | 'history'>('routines');
  const [selectedRoutineId, setSelectedRoutineId] = useState<string>(
    () => routines[0]?.id ?? '',
  );
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(
    () => sessions[0]?.id ?? null,
  );
  const [addingSlotDayId, setAddingSlotDayId] = useState<string | null>(null);
  const [slotExerciseId, setSlotExerciseId] = useState<string>(
    () => allExercises[0]?.id ?? 'ex-barbell-bench-press',
  );
  const [slotSets, setSlotSets] = useState('3');
  const [slotReps, setSlotReps] = useState('8-10');
  const [slotWeight, setSlotWeight] = useState('60');
  const [slotRest, setSlotRest] = useState('90');

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newRoutineName, setNewRoutineName] = useState('');
  const [newRoutineDesc, setNewRoutineDesc] = useState('');
  const [newRoutineDaysCount, setNewRoutineDaysCount] = useState('3');
  const [newDayName, setNewDayName] = useState('Day 1 — Strength Foundation');
  const [newDayExerciseIds, setNewDayExerciseIds] = useState<string[]>([
    'ex-barbell-back-squat',
    'ex-barbell-bench-press',
    'ex-barbell-bent-over-row',
  ]);

  const selectedRoutine = useMemo(
    () => routines.find((r) => r.id === selectedRoutineId) ?? routines[0] ?? null,
    [routines, selectedRoutineId],
  );

  const summaryStats = useMemo(() => {
    const recent30 = sessions.slice(0, 30);
    const totalVol = recent30.reduce((sum, s) => sum + s.totalVolumeKg, 0);
    const totalPrs = recent30.reduce((sum, s) => sum + s.prCount, 0);
    const totalMinutes = recent30.reduce((sum, s) => sum + s.durationMinutes, 0);
    return {
      sessionCount: sessions.length,
      totalVol,
      totalPrs,
      avgDuration: sessions.length > 0 ? Math.round(totalMinutes / recent30.length) : 0,
    };
  }, [sessions]);

  const handleSaveNewRoutine = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newRoutineName.trim();
    if (!trimmedName) return;

    const slots = newDayExerciseIds.map((exId) => {
      const ex = findExerciseById(exId, customExercises);
      return {
        id: createId('slot'),
        exerciseId: exId,
        sets: 3,
        reps: '8-10',
        targetWeightKg: ex?.equipment === 'Bodyweight' ? 0 : 50,
        restSec: ex?.defaultRestSec ?? 90,
      };
    });

    const created: Routine = {
      id: createId('routine'),
      name: trimmedName,
      description:
        newRoutineDesc.trim() || 'Custom progressive overload strength split.',
      daysPerWeek: Math.max(1, Math.min(7, Number.parseInt(newRoutineDaysCount, 10) || 3)),
      source: 'user',
      createdAt: new Date().toISOString(),
      days: [
        {
          id: createId('day'),
          name: newDayName.trim() || 'Day 1 — Training',
          focus: 'Primary strength lifts',
          slots,
        },
      ],
    };

    onCreateRoutine(created);
    setSelectedRoutineId(created.id);
    setNewRoutineName('');
    setNewRoutineDesc('');
    setCreateModalOpen(false);
  };

  const handleConfirmAddSlot = (routineId: string, dayId: string) => {
    const weightNum = Number.parseFloat(slotWeight) || 0;
    onAddSlotToDay(routineId, dayId, {
      exerciseId: slotExerciseId,
      sets: Number.parseInt(slotSets, 10) || 3,
      reps: slotReps.trim() || '8-10',
      targetWeightKg: unitToKg(weightNum, unit),
      restSec: Number.parseInt(slotRest, 10) || 90,
    });
    setAddingSlotDayId(null);
  };

  const toggleInitialExercise = (exId: string) => {
    setNewDayExerciseIds((prev) =>
      prev.includes(exId) ? prev.filter((id) => id !== exId) : [...prev, exId],
    );
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Strip + Quick Actions */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--wger-text)]">
            Training &amp; Workout Planner
          </h1>
          <p className="mt-0.5 text-sm text-[var(--wger-muted)]">
            {summaryStats.sessionCount} sessions logged ·{' '}
            <span className="font-semibold text-[var(--wger-text)] tabular-nums">
              {formatVolume(summaryStats.totalVol, unit)}
            </span>{' '}
            recent tonnage · {summaryStats.totalPrs} PRs recorded · avg{' '}
            {summaryStats.avgDuration} min
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasActiveSession && (
            <button
              type="button"
              onClick={onResumeActiveSession}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--wger-success)] px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Resume Live Session</span>
            </button>
          )}
          <button
            type="button"
            data-testid="start-freestyle-btn"
            onClick={onStartFreestyle}
            className="flex items-center gap-1.5 rounded-xl border border-[var(--wger-border)] bg-[var(--wger-surface-muted)] px-3.5 py-2 text-sm font-semibold text-[var(--wger-text)] transition-colors hover:border-[var(--wger-accent)]"
          >
            <Play className="h-4 w-4" />
            <span>Freestyle Workout</span>
          </button>
          <button
            type="button"
            data-testid="create-routine-btn"
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--wger-primary)] px-3.5 py-2 text-sm font-semibold text-[var(--wger-on-primary)] shadow-xs transition-colors hover:bg-[var(--wger-primary-hover)]"
          >
            <Plus className="h-4 w-4" />
            <span>New Routine</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--wger-border)]">
        <button
          type="button"
          data-testid="workouts-subtab-routines"
          onClick={() => setSubTab('routines')}
          className={`border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${
            subTab === 'routines'
              ? 'border-[var(--wger-primary)] text-[var(--wger-primary)]'
              : 'border-transparent text-[var(--wger-muted)] hover:text-[var(--wger-text)]'
          }`}
        >
          Split Routines ({routines.length})
        </button>
        <button
          type="button"
          data-testid="workouts-subtab-history"
          onClick={() => setSubTab('history')}
          className={`border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${
            subTab === 'history'
              ? 'border-[var(--wger-primary)] text-[var(--wger-primary)]'
              : 'border-transparent text-[var(--wger-muted)] hover:text-[var(--wger-text)]'
          }`}
        >
          Session History ({sessions.length})
        </button>
      </div>

      {subTab === 'routines' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Routine Selector Rail */}
          <div className="space-y-3 lg:col-span-4">
            {routines.map((routine) => {
              const isSelected = selectedRoutine?.id === routine.id;
              return (
                <div
                  key={routine.id}
                  data-testid={`routine-card-${routine.id}`}
                  onClick={() => setSelectedRoutineId(routine.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedRoutineId(routine.id);
                    }
                  }}
                  className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                    isSelected
                      ? 'border-[var(--wger-primary)] bg-[var(--wger-surface)] ring-2 ring-[var(--wger-primary)]/20'
                      : 'border-[var(--wger-border)] bg-[var(--wger-surface)] hover:border-[var(--wger-accent)]/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="text-base font-bold text-[var(--wger-text)]">
                          {routine.name}
                        </h2>
                        {routine.source === 'ai-coach' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--wger-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--wger-accent)]">
                            <Sparkles className="h-3 w-3" />
                            AI Coach
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--wger-muted)]">
                        {routine.description}
                      </p>
                    </div>
                    {routines.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Delete ${routine.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteRoutine(routine.id);
                        }}
                        className="rounded-lg p-1.5 text-[var(--wger-muted)] transition-colors hover:bg-[var(--wger-danger-soft)] hover:text-[var(--wger-danger)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="mt-3 flex items-center gap-3 text-xs font-semibold text-[var(--wger-muted)]">
                    <span className="rounded-md bg-[var(--wger-surface-muted)] px-2 py-0.5 text-[var(--wger-text)]">
                      {routine.daysPerWeek} days / wk
                    </span>
                    <span>{routine.days.length} split templates</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Routine Days */}
          <div className="space-y-4 lg:col-span-8">
            {selectedRoutine ? (
              selectedRoutine.days.map((day) => (
                <section
                  key={day.id}
                  data-testid={`routine-day-${day.id}`}
                  className="overflow-hidden rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--wger-border)] bg-[var(--wger-surface-muted)]/60 px-5 py-3.5">
                    <div>
                      <h3 className="text-base font-bold text-[var(--wger-text)]">
                        {day.name}
                      </h3>
                      <p className="text-xs text-[var(--wger-muted)]">
                        {day.focus} · {day.slots.length} exercises
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid={`start-day-btn-${day.id}`}
                      onClick={() => onStartRoutineDay(selectedRoutine, day)}
                      className="flex items-center gap-1.5 rounded-xl bg-[var(--wger-primary)] px-3.5 py-2 text-sm font-semibold text-[var(--wger-on-primary)] shadow-xs transition-colors hover:bg-[var(--wger-primary-hover)]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Start Workout</span>
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--wger-border)]">
                    {day.slots.map((slot) => {
                      const ex = findExerciseById(slot.exerciseId, customExercises);
                      return (
                        <div
                          key={slot.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-[var(--wger-text)]">
                              {ex?.name ?? slot.exerciseId}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--wger-muted)]">
                              <span>{ex?.muscleGroup ?? 'Strength'}</span>
                              <span>·</span>
                              <span>{ex?.equipment ?? 'Barbell'}</span>
                              {slot.note && (
                                <>
                                  <span>·</span>
                                  <span className="italic">{slot.note}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-4 tabular-nums">
                            <span className="rounded-md bg-[var(--wger-accent-soft)] px-2.5 py-1 text-xs font-bold text-[var(--wger-accent)]">
                              {slot.sets} × {slot.reps}
                            </span>
                            <span className="w-20 text-right text-xs font-semibold text-[var(--wger-text)]">
                              {slot.targetWeightKg > 0
                                ? formatWeight(slot.targetWeightKg, unit)
                                : 'BW'}
                            </span>
                            <span className="flex items-center gap-1 text-xs text-[var(--wger-muted)]">
                              <Clock className="h-3.5 w-3.5" />
                              {slot.restSec}s
                            </span>
                            <button
                              type="button"
                              aria-label={`Remove ${ex?.name ?? 'exercise'}`}
                              onClick={() =>
                                onRemoveSlotFromDay(selectedRoutine.id, day.id, slot.id)
                              }
                              className="rounded-md p-1 text-[var(--wger-muted)] hover:text-[var(--wger-danger)]"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Inline Add Exercise Slot */}
                  <div className="border-t border-[var(--wger-border)] px-5 py-3">
                    {addingSlotDayId === day.id ? (
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="flex-1 min-w-[180px]">
                          <span className="block text-[11px] font-semibold text-[var(--wger-muted)]">
                            Exercise
                          </span>
                          <select
                            value={slotExerciseId}
                            onChange={(e) => setSlotExerciseId(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[var(--wger-border)] bg-[var(--wger-surface)] px-2.5 py-1.5 text-sm text-[var(--wger-text)]"
                          >
                            {allExercises.map((ex) => (
                              <option key={ex.id} value={ex.id}>
                                {ex.name} ({ex.muscleGroup})
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="w-16">
                          <span className="block text-[11px] font-semibold text-[var(--wger-muted)]">
                            Sets
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={12}
                            value={slotSets}
                            onChange={(e) => setSlotSets(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[var(--wger-border)] bg-[var(--wger-surface)] px-2 py-1.5 text-sm text-[var(--wger-text)]"
                          />
                        </label>
                        <label className="w-20">
                          <span className="block text-[11px] font-semibold text-[var(--wger-muted)]">
                            Reps
                          </span>
                          <input
                            type="text"
                            value={slotReps}
                            onChange={(e) => setSlotReps(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[var(--wger-border)] bg-[var(--wger-surface)] px-2 py-1.5 text-sm text-[var(--wger-text)]"
                          />
                        </label>
                        <label className="w-24">
                          <span className="block text-[11px] font-semibold text-[var(--wger-muted)]">
                            Load ({unit})
                          </span>
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={slotWeight}
                            onChange={(e) => setSlotWeight(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[var(--wger-border)] bg-[var(--wger-surface)] px-2 py-1.5 text-sm text-[var(--wger-text)]"
                          />
                        </label>
                        <label className="w-20">
                          <span className="block text-[11px] font-semibold text-[var(--wger-muted)]">
                            Rest (s)
                          </span>
                          <input
                            type="number"
                            min={15}
                            max={360}
                            step={15}
                            value={slotRest}
                            onChange={(e) => setSlotRest(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[var(--wger-border)] bg-[var(--wger-surface)] px-2 py-1.5 text-sm text-[var(--wger-text)]"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleConfirmAddSlot(selectedRoutine.id, day.id)}
                          className="rounded-lg bg-[var(--wger-primary)] px-3 py-1.5 text-sm font-semibold text-[var(--wger-on-primary)]"
                        >
                          Add
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddingSlotDayId(null)}
                          className="rounded-lg border border-[var(--wger-border)] px-3 py-1.5 text-sm text-[var(--wger-muted)]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAddingSlotDayId(day.id)}
                        className="flex items-center gap-1.5 text-xs font-semibold text-[var(--wger-accent)] hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Exercise to {day.name.split('—')[0]?.trim()}</span>
                      </button>
                    )}
                  </div>
                </section>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--wger-border)] p-8 text-center text-sm text-[var(--wger-muted)]">
                Create a routine or use AI Coach to build a progressive split.
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Session History List */
        <div data-testid="session-history-list" className="space-y-3">
          {sessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--wger-border)] bg-[var(--wger-surface)] p-8 text-center text-sm text-[var(--wger-muted)]">
              No workouts logged yet. Start a routine day to record your first session.
            </div>
          ) : (
            sessions.map((session) => {
              const isExpanded = expandedSessionId === session.id;
              return (
                <article
                  key={session.id}
                  data-testid={`history-session-${session.id}`}
                  className="overflow-hidden rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] shadow-xs"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      setExpandedSessionId(isExpanded ? null : session.id)
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setExpandedSessionId(isExpanded ? null : session.id);
                      }
                    }}
                    className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-[var(--wger-surface-muted)]/40"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--wger-muted)] tabular-nums">
                          <Calendar className="h-3.5 w-3.5" />
                          {session.date}
                        </span>
                        <h3 className="text-base font-bold text-[var(--wger-text)]">
                          {session.dayName}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                            session.impression === 'good'
                              ? 'bg-[var(--wger-success-soft)] text-[var(--wger-success)]'
                              : session.impression === 'bad'
                                ? 'bg-[var(--wger-danger-soft)] text-[var(--wger-danger)]'
                                : 'bg-[var(--wger-surface-muted)] text-[var(--wger-muted)]'
                          }`}
                        >
                          {session.impression}
                        </span>
                        {session.prCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--wger-gold-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--wger-gold)]">
                            <Trophy className="h-3 w-3" />
                            {session.prCount} PR{session.prCount > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--wger-muted)]">
                        {session.routineName}
                        {session.notes ? ` · “${session.notes}”` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs font-semibold tabular-nums">
                      <span className="text-[var(--wger-text)]">
                        {formatVolume(session.totalVolumeKg, unit)}
                      </span>
                      <span className="text-[var(--wger-muted)]">
                        {session.completedSets} sets
                      </span>
                      <span className="flex items-center gap-1 text-[var(--wger-muted)]">
                        <Clock className="h-3.5 w-3.5" />
                        {session.durationMinutes} min
                      </span>
                      <span className="flex items-center gap-1 text-[var(--wger-muted)]">
                        <Flame className="h-3.5 w-3.5 text-[var(--wger-danger)]" />
                        ~{session.estimatedCalories} kcal
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete workout on ${session.date}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSession(session.id);
                        }}
                        className="rounded-md p-1 text-[var(--wger-muted)] hover:text-[var(--wger-danger)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-[var(--wger-muted)]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-[var(--wger-muted)]" />
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-[var(--wger-border)] bg-[var(--wger-canvas)]/50 px-5 py-4">
                      <div className="grid gap-3 md:grid-cols-2">
                        {session.exercises.map((ex) => (
                          <div
                            key={`${session.id}-${ex.exerciseId}`}
                            className="rounded-xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-sm font-bold text-[var(--wger-text)]">
                                {ex.exerciseName}
                              </div>
                              <span className="rounded bg-[var(--wger-surface-muted)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--wger-muted)]">
                                {ex.muscleGroup}
                              </span>
                            </div>
                            <ul className="mt-2 space-y-1 text-xs tabular-nums">
                              {ex.sets.map((s) => {
                                const est1Rm = calculateEpley1Rm(s.weightKg, s.reps);
                                return (
                                  <li
                                    key={s.id}
                                    className="flex items-center justify-between text-[var(--wger-muted)]"
                                  >
                                    <span>
                                      Set {s.setNumber}:{' '}
                                      <strong className="text-[var(--wger-text)]">
                                        {s.weightKg > 0
                                          ? formatWeight(s.weightKg, unit)
                                          : 'BW'}{' '}
                                        × {s.reps}
                                      </strong>
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                      {est1Rm > 0 && (
                                        <span>1RM {formatWeight(est1Rm, unit)}</span>
                                      )}
                                      {s.isPr && (
                                        <span className="inline-flex items-center gap-0.5 rounded bg-[var(--wger-gold-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--wger-gold)]">
                                          <Trophy className="h-2.5 w-2.5" />
                                          PR
                                        </span>
                                      )}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Create New Routine Modal */}
      {createModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create new workout routine"
          data-testid="routine-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form
            onSubmit={handleSaveNewRoutine}
            className="w-full max-w-lg rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--wger-text)]">
                Create Split Routine
              </h2>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-lg p-1 text-[var(--wger-muted)] hover:text-[var(--wger-text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="text-xs font-semibold text-[var(--wger-muted)]">
                  Routine Name
                </span>
                <input
                  type="text"
                  required
                  data-testid="routine-name-input"
                  placeholder="e.g. 4-Day Hypertrophy Torso/Limbs"
                  value={newRoutineName}
                  onChange={(e) => setNewRoutineName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                />
              </label>

              <div className="grid grid-cols-3 gap-3">
                <label className="col-span-2 block">
                  <span className="text-xs font-semibold text-[var(--wger-muted)]">
                    First Day Template Name
                  </span>
                  <input
                    type="text"
                    value={newDayName}
                    onChange={(e) => setNewDayName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--wger-muted)]">
                    Days / Wk
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={newRoutineDaysCount}
                    onChange={(e) => setNewRoutineDaysCount(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-[var(--wger-muted)]">
                  Description
                </span>
                <input
                  type="text"
                  placeholder="Goals, progression rule, or split notes"
                  value={newRoutineDesc}
                  onChange={(e) => setNewRoutineDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                />
              </label>

              <div>
                <span className="text-xs font-semibold text-[var(--wger-muted)]">
                  Starter Exercises ({newDayExerciseIds.length} selected)
                </span>
                <div className="mt-1.5 grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] p-2">
                  {allExercises.slice(0, 16).map((ex) => {
                    const checked = newDayExerciseIds.includes(ex.id);
                    return (
                      <label
                        key={ex.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs text-[var(--wger-text)] hover:bg-[var(--wger-surface)]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleInitialExercise(ex.id)}
                        />
                        <span className="truncate">{ex.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-xl border border-[var(--wger-border)] px-4 py-2 text-sm font-semibold text-[var(--wger-muted)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="routine-save-btn"
                className="rounded-xl bg-[var(--wger-primary)] px-4 py-2 text-sm font-semibold text-[var(--wger-on-primary)] hover:bg-[var(--wger-primary-hover)]"
              >
                Save Routine
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
