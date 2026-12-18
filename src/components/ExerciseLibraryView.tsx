import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Dumbbell,
  Play,
  Plus,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { EQUIPMENT_TYPES, MUSCLE_GROUPS } from '../wger/exerciseCatalog';
import { computeHistoricalPrMap, formatWeight } from '../wger/strengthMath';
import type {
  EquipmentType,
  Exercise,
  ExerciseMechanics,
  MuscleGroup,
  WeightUnit,
  WorkoutSessionRecord,
} from '../wger/types';

export interface ExerciseLibraryViewProps {
  readonly allExercises: readonly Exercise[];
  readonly sessions: readonly WorkoutSessionRecord[];
  readonly unit: WeightUnit;
  readonly hasActiveSession: boolean;
  readonly onAddCustomExercise: (input: Omit<Exercise, 'id' | 'isCustom'>) => void;
  readonly onDeleteCustomExercise: (exerciseId: string) => void;
  readonly onAddToActiveSession: (exerciseId: string) => void;
}

export function ExerciseLibraryView({
  allExercises,
  sessions,
  unit,
  hasActiveSession,
  onAddCustomExercise,
  onDeleteCustomExercise,
  onAddToActiveSession,
}: ExerciseLibraryViewProps) {
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroup | 'All'>('All');
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentType | 'All'>('All');
  const [customOnly, setCustomOnly] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState<MuscleGroup>('Chest');
  const [newEquipment, setNewEquipment] = useState<EquipmentType>('Barbell');
  const [newMechanics, setNewMechanics] = useState<ExerciseMechanics>('Compound');
  const [newRestSec, setNewRestSec] = useState('90');
  const [newCues, setNewCues] = useState('');

  const prMap = useMemo(() => computeHistoricalPrMap(sessions), [sessions]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allExercises.filter((ex) => {
      if (muscleFilter !== 'All' && ex.muscleGroup !== muscleFilter) return false;
      if (equipmentFilter !== 'All' && ex.equipment !== equipmentFilter) return false;
      if (customOnly && !ex.isCustom) return false;
      if (q) {
        const hay = `${ex.name} ${ex.muscleGroup} ${ex.equipment} ${ex.mechanics} ${ex.formCues.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allExercises, search, muscleFilter, equipmentFilter, customOnly]);

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;

    const cues = newCues
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    onAddCustomExercise({
      name: trimmed,
      muscleGroup: newMuscle,
      secondaryMuscles: [],
      equipment: newEquipment,
      mechanics: newMechanics,
      defaultRestSec: Math.max(30, Math.min(300, Number.parseInt(newRestSec, 10) || 90)),
      formCues:
        cues.length > 0
          ? cues
          : ['Brace core and move through full controlled range of motion.'],
    });

    setNewName('');
    setNewCues('');
    setCreateOpen(false);
  };

  return (
    <div data-testid="exercise-library-view" className="space-y-5">
      {/* Header & Search */}
      <div className="rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--wger-text)]">
              Exercise Library
            </h1>
            <p
              data-testid="exercise-count-label"
              className="mt-0.5 text-sm text-[var(--wger-muted)]"
            >
              Showing {filteredExercises.length} of {allExercises.length} offline strength
              &amp; mobility exercises
            </p>
          </div>
          <button
            type="button"
            data-testid="open-custom-exercise-btn"
            onClick={() => setCreateOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--wger-primary)] px-3.5 py-2 text-sm font-semibold text-[var(--wger-on-primary)] shadow-xs hover:bg-[var(--wger-primary-hover)]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Custom Exercise</span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[var(--wger-muted)]" />
          <input
            type="text"
            data-testid="exercise-search-input"
            placeholder="Search exercises, muscle groups, equipment, or form cues..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] py-2 pl-10 pr-4 text-sm text-[var(--wger-text)]"
          />
        </div>

        {/* Muscle Group Filters */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold uppercase tracking-wide text-[var(--wger-muted)]">
            Muscle:
          </span>
          {(['All', ...MUSCLE_GROUPS] as const).map((group) => (
            <button
              key={group}
              type="button"
              data-testid={`filter-muscle-${group}`}
              aria-pressed={muscleFilter === group}
              onClick={() => setMuscleFilter(group)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                muscleFilter === group
                  ? 'bg-[var(--wger-primary)] text-[var(--wger-on-primary)]'
                  : 'bg-[var(--wger-surface-muted)] text-[var(--wger-muted)] hover:text-[var(--wger-text)]'
              }`}
            >
              {group}
            </button>
          ))}
        </div>

        {/* Equipment Filters */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold uppercase tracking-wide text-[var(--wger-muted)]">
            Equipment:
          </span>
          {(['All', ...EQUIPMENT_TYPES] as const).map((eq) => (
            <button
              key={eq}
              type="button"
              data-testid={`filter-equipment-${eq}`}
              aria-pressed={equipmentFilter === eq}
              onClick={() => setEquipmentFilter(eq)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                equipmentFilter === eq
                  ? 'bg-[var(--wger-accent)] text-white'
                  : 'bg-[var(--wger-surface-muted)] text-[var(--wger-muted)] hover:text-[var(--wger-text)]'
              }`}
            >
              {eq}
            </button>
          ))}

          <button
            type="button"
            data-testid="filter-custom-only"
            aria-pressed={customOnly}
            onClick={() => setCustomOnly((v) => !v)}
            className={`ml-auto rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              customOnly
                ? 'border-[var(--wger-gold)] bg-[var(--wger-gold-soft)] text-[var(--wger-gold)]'
                : 'border-[var(--wger-border)] text-[var(--wger-muted)] hover:text-[var(--wger-text)]'
            }`}
          >
            Custom Only
          </button>
        </div>
      </div>

      {/* Exercise Cards Grid */}
      {filteredExercises.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--wger-border)] bg-[var(--wger-surface)] p-8 text-center text-sm text-[var(--wger-muted)]">
          No exercises match the active filters. Clear filters or create a custom exercise.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredExercises.map((ex) => {
            const pr = prMap.get(ex.id);
            return (
              <article
                key={ex.id}
                data-testid={`exercise-card-${ex.id}`}
                onClick={() => setSelectedExercise(ex)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedExercise(ex);
                  }
                }}
                className="flex cursor-pointer flex-col justify-between rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-4 shadow-xs transition-all hover:border-[var(--wger-accent)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-bold text-[var(--wger-text)]">{ex.name}</h2>
                    {ex.isCustom && (
                      <span className="shrink-0 rounded-full bg-[var(--wger-gold-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--wger-gold)]">
                        Custom
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className="rounded-md bg-[var(--wger-accent-soft)] px-2 py-0.5 text-[var(--wger-accent)]">
                      {ex.muscleGroup}
                    </span>
                    <span className="rounded-md bg-[var(--wger-surface-muted)] px-2 py-0.5 text-[var(--wger-muted)]">
                      {ex.equipment}
                    </span>
                    <span className="rounded-md bg-[var(--wger-surface-muted)] px-2 py-0.5 text-[var(--wger-muted)]">
                      {ex.mechanics}
                    </span>
                  </div>

                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[var(--wger-muted)]">
                    {ex.formCues[0]}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[var(--wger-border)]/70 pt-2.5 text-xs">
                  {pr ? (
                    <span className="inline-flex items-center gap-1 font-bold text-[var(--wger-gold)] tabular-nums">
                      <Trophy className="h-3.5 w-3.5" />
                      1RM {formatWeight(pr.best1RmKg, unit)}
                    </span>
                  ) : (
                    <span className="text-[var(--wger-muted)]">Rest {ex.defaultRestSec}s</span>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddToActiveSession(ex.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--wger-surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--wger-primary)] hover:bg-[var(--wger-accent-soft)]"
                  >
                    <Play className="h-3 w-3" />
                    <span>{hasActiveSession ? 'Add to Session' : 'Train Now'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Exercise Detail Modal */}
      {selectedExercise && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedExercise.name}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Dumbbell className="h-5 w-5 text-[var(--wger-primary)]" />
                  <h2 className="text-lg font-bold text-[var(--wger-text)]">
                    {selectedExercise.name}
                  </h2>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-semibold">
                  <span className="rounded-md bg-[var(--wger-accent-soft)] px-2 py-0.5 text-[var(--wger-accent)]">
                    Primary: {selectedExercise.muscleGroup}
                  </span>
                  <span className="rounded-md bg-[var(--wger-surface-muted)] px-2 py-0.5 text-[var(--wger-muted)]">
                    {selectedExercise.equipment}
                  </span>
                  <span className="rounded-md bg-[var(--wger-surface-muted)] px-2 py-0.5 text-[var(--wger-muted)]">
                    {selectedExercise.mechanics}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExercise(null)}
                className="rounded-lg p-1 text-[var(--wger-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {prMap.get(selectedExercise.id) && (
              <div className="mt-4 flex items-center justify-between rounded-xl bg-[var(--wger-gold-soft)] px-4 py-2.5 text-xs font-bold text-[var(--wger-gold)] tabular-nums">
                <span className="flex items-center gap-1.5">
                  <Trophy className="h-4 w-4" />
                  All-Time Epley 1RM:{' '}
                  {formatWeight(prMap.get(selectedExercise.id)!.best1RmKg, unit)}
                </span>
                <span>
                  Best Set:{' '}
                  {formatWeight(prMap.get(selectedExercise.id)!.bestWeightKg, unit)} ×{' '}
                  {prMap.get(selectedExercise.id)!.bestReps}
                </span>
              </div>
            )}

            <div className="mt-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--wger-muted)]">
                Form &amp; Execution Cues
              </h3>
              <ul className="mt-2 space-y-2 text-sm text-[var(--wger-text)]">
                {selectedExercise.formCues.map((cue, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--wger-success)]" />
                    <span>{cue}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex items-center justify-between gap-2">
              {selectedExercise.isCustom ? (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCustomExercise(selectedExercise.id);
                    setSelectedExercise(null);
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-[var(--wger-danger)]/40 px-3 py-2 text-xs font-bold text-[var(--wger-danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Custom</span>
                </button>
              ) : (
                <span className="text-xs text-[var(--wger-muted)]">
                  Default Rest: {selectedExercise.defaultRestSec}s
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  onAddToActiveSession(selectedExercise.id);
                  setSelectedExercise(null);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--wger-primary)] px-4 py-2 text-sm font-semibold text-[var(--wger-on-primary)]"
              >
                <Play className="h-4 w-4" />
                <span>{hasActiveSession ? 'Add to Active Session' : 'Start Session with Exercise'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Custom Exercise Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add custom exercise"
          data-testid="custom-exercise-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form
            onSubmit={handleCreateCustom}
            className="w-full max-w-lg rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--wger-text)]">
                Add Custom Exercise
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-[var(--wger-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="text-xs font-semibold text-[var(--wger-muted)]">
                  Exercise Name
                </span>
                <input
                  type="text"
                  required
                  data-testid="custom-exercise-name-input"
                  placeholder="e.g. Landmine Viking Press"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--wger-muted)]">
                    Muscle Group
                  </span>
                  <select
                    value={newMuscle}
                    onChange={(e) => setNewMuscle(e.target.value as MuscleGroup)}
                    className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                  >
                    {MUSCLE_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--wger-muted)]">
                    Equipment
                  </span>
                  <select
                    value={newEquipment}
                    onChange={(e) => setNewEquipment(e.target.value as EquipmentType)}
                    className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                  >
                    {EQUIPMENT_TYPES.map((eq) => (
                      <option key={eq} value={eq}>
                        {eq}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--wger-muted)]">
                    Mechanics
                  </span>
                  <select
                    value={newMechanics}
                    onChange={(e) => setNewMechanics(e.target.value as ExerciseMechanics)}
                    className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                  >
                    <option value="Compound">Compound</option>
                    <option value="Isolation">Isolation</option>
                    <option value="Mobility">Mobility</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--wger-muted)]">
                    Default Rest (sec)
                  </span>
                  <input
                    type="number"
                    min={30}
                    max={300}
                    step={15}
                    value={newRestSec}
                    onChange={(e) => setNewRestSec(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-[var(--wger-muted)]">
                  Form Cues (one per line)
                </span>
                <textarea
                  rows={3}
                  placeholder="Brace abs before pressing&#10;Keep ribs stacked over pelvis"
                  value={newCues}
                  onChange={(e) => setNewCues(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                />
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl border border-[var(--wger-border)] px-4 py-2 text-sm font-semibold text-[var(--wger-muted)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="custom-exercise-submit-btn"
                className="rounded-xl bg-[var(--wger-primary)] px-4 py-2 text-sm font-semibold text-[var(--wger-on-primary)]"
              >
                Save Exercise
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
