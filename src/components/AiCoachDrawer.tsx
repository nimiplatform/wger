import { useRef, useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  Check,
  Dumbbell,
  Loader2,
  Sparkles,
  StopCircle,
  X,
} from 'lucide-react';
import {
  convertGeneratedPlanToRoutine,
  streamAnalyzeProgress,
  streamBuildRoutine,
  TRAINER_SLOT_ID,
  type GeneratedRoutinePlan,
  type ProgressAnalysisReport,
  type TrainingGoal,
} from '../nimi/trainer';
import { EQUIPMENT_TYPES } from '../wger/exerciseCatalog';
import { formatWeight } from '../wger/strengthMath';
import type {
  EquipmentType,
  Exercise,
  Routine,
  WeightUnit,
  WorkoutSessionRecord,
} from '../wger/types';

export type AiCoachTab = 'builder' | 'analysis';

export interface AiCoachDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly unit: WeightUnit;
  readonly allExercises: readonly Exercise[];
  readonly sessions: readonly WorkoutSessionRecord[];
  readonly onSaveRoutine: (routine: Routine) => void;
}

const GOALS: readonly TrainingGoal[] = [
  'Hypertrophy',
  'Strength',
  'Powerbuilding',
  'Athletic Conditioning',
  'Home Minimalist',
] as const;

export function AiCoachDrawer({
  open,
  onClose,
  unit,
  allExercises,
  sessions,
  onSaveRoutine,
}: AiCoachDrawerProps) {
  const [tab, setTab] = useState<AiCoachTab>('builder');
  const [goal, setGoal] = useState<TrainingGoal>('Powerbuilding');
  const [daysPerWeek, setDaysPerWeek] = useState<number>(4);
  const [selectedEquipment, setSelectedEquipment] = useState<EquipmentType[]>([
    'Barbell',
    'Dumbbell',
    'Cable',
    'Bodyweight',
  ]);
  const [builderNotes, setBuilderNotes] = useState('');

  const [analysisQuestion, setAnalysisQuestion] = useState('');

  const [streaming, setStreaming] = useState(false);
  const [streamPreview, setStreamPreview] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [generatedPlan, setGeneratedPlan] = useState<GeneratedRoutinePlan | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [analysisReport, setAnalysisReport] = useState<ProgressAnalysisReport | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  if (!open) return null;

  const toggleEquipment = (eq: EquipmentType) => {
    setSelectedEquipment((prev) =>
      prev.includes(eq) ? prev.filter((item) => item !== eq) : [...prev, eq],
    );
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleGenerateRoutine = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setStreamPreview('');
    setErrorMessage(null);
    setGeneratedPlan(null);
    setSavedNotice(false);

    const outcome = await streamBuildRoutine({
      goal,
      daysPerWeek,
      equipment: selectedEquipment,
      unit,
      notes: builderNotes,
      catalog: allExercises,
      signal: controller.signal,
      onDelta: (_delta, accumulated) => setStreamPreview(accumulated),
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
    }
    setStreaming(false);

    if (outcome.status === 'completed') {
      setGeneratedPlan(outcome.plan);
      setStreamPreview('');
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
    // `connection-required` is handled cleanly by `<nimi-shell>` sliding out Nimi Center.
  };

  const handleAnalyzeProgress = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setStreamPreview('');
    setErrorMessage(null);
    setAnalysisReport(null);

    const outcome = await streamAnalyzeProgress({
      sessions,
      unit,
      question: analysisQuestion,
      signal: controller.signal,
      onDelta: (_delta, accumulated) => setStreamPreview(accumulated),
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
    }
    setStreaming(false);

    if (outcome.status === 'completed') {
      setAnalysisReport(outcome.report);
      setStreamPreview('');
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
  };

  const handleSaveGeneratedRoutine = () => {
    if (!generatedPlan) return;
    const routine = convertGeneratedPlanToRoutine(generatedPlan);
    onSaveRoutine(routine);
    setSavedNotice(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Strength Coach and Routine Builder"
      data-testid="ai-coach-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[var(--wger-border)] bg-[var(--wger-surface)] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[var(--wger-border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--wger-accent-soft)] text-[var(--wger-accent)]">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[var(--wger-text)]">
                AI Strength Coach
              </h2>
              <p className="text-xs text-[var(--wger-muted)]">
                On-demand progressive routine builder &amp; PR advisor
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="ai-coach-close-btn"
            aria-label="Close AI Strength Coach"
            onClick={() => {
              handleCancel();
              onClose();
            }}
            className="rounded-lg p-1.5 text-[var(--wger-muted)] hover:bg-[var(--wger-surface-muted)] hover:text-[var(--wger-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Model Selector Pill (mounted ONLY inside this on-demand AI drawer) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wger-border)] bg-[var(--wger-surface-muted)]/60 px-5 py-2.5">
          <div data-testid="ai-coach-model-pill" className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--wger-muted)]">Model:</span>
            <nimi-model-pill slot-id={TRAINER_SLOT_ID} />
          </div>
          <span className="text-[11px] text-[var(--wger-muted)]">
            AI outputs are informational fitness guidance.
          </span>
        </div>

        {/* Mode Tabs */}
        <div className="flex border-b border-[var(--wger-border)] px-5 pt-2">
          <button
            type="button"
            data-testid="ai-tab-builder"
            onClick={() => setTab('builder')}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-bold transition-colors ${
              tab === 'builder'
                ? 'border-[var(--wger-primary)] text-[var(--wger-primary)]'
                : 'border-transparent text-[var(--wger-muted)] hover:text-[var(--wger-text)]'
            }`}
          >
            <Dumbbell className="h-3.5 w-3.5" />
            <span>Routine Builder</span>
          </button>
          <button
            type="button"
            data-testid="ai-tab-analysis"
            onClick={() => setTab('analysis')}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-bold transition-colors ${
              tab === 'analysis'
                ? 'border-[var(--wger-primary)] text-[var(--wger-primary)]'
                : 'border-transparent text-[var(--wger-muted)] hover:text-[var(--wger-text)]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Volume &amp; PR Coach</span>
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {tab === 'builder' ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--wger-muted)]">
                    Training Goal
                  </span>
                  <select
                    data-testid="ai-goal-select"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value as TrainingGoal)}
                    className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                  >
                    {GOALS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--wger-muted)]">
                    Days per Week
                  </span>
                  <select
                    data-testid="ai-days-select"
                    value={daysPerWeek}
                    onChange={(e) => setDaysPerWeek(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                  >
                    {[2, 3, 4, 5, 6].map((d) => (
                      <option key={d} value={d}>
                        {d} days / week
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div>
                <span className="text-xs font-semibold text-[var(--wger-muted)]">
                  Available Equipment
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {EQUIPMENT_TYPES.map((eq) => {
                    const active = selectedEquipment.includes(eq);
                    return (
                      <button
                        key={eq}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleEquipment(eq)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[var(--wger-primary)] text-[var(--wger-on-primary)]'
                            : 'bg-[var(--wger-surface-muted)] text-[var(--wger-muted)]'
                        }`}
                      >
                        {eq}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-[var(--wger-muted)]">
                  Focus &amp; Constraints (optional)
                </span>
                <textarea
                  rows={2}
                  placeholder="e.g. 45-minute sessions, emphasize upper chest and posterior chain, knee-friendly squats"
                  value={builderNotes}
                  onChange={(e) => setBuilderNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                />
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={streaming}
                  data-testid="ai-generate-routine-btn"
                  onClick={() => void handleGenerateRoutine()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--wger-primary)] px-4 py-2.5 text-sm font-bold text-[var(--wger-on-primary)] disabled:opacity-60"
                >
                  {streaming ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>{streaming ? 'Building Routine...' : 'Generate Progressive Routine'}</span>
                </button>
                {streaming && (
                  <button
                    type="button"
                    data-testid="ai-cancel-stream-btn"
                    onClick={handleCancel}
                    className="flex items-center gap-1 rounded-xl border border-[var(--wger-border)] px-3 py-2.5 text-xs font-bold text-[var(--wger-danger)]"
                  >
                    <StopCircle className="h-4 w-4" />
                    <span>Stop</span>
                  </button>
                )}
              </div>

              {generatedPlan && (
                <div className="space-y-3 rounded-2xl border border-[var(--wger-primary)]/40 bg-[var(--wger-canvas)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[var(--wger-text)]">
                        {generatedPlan.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--wger-muted)]">
                        {generatedPlan.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="ai-save-routine-btn"
                      disabled={savedNotice}
                      onClick={handleSaveGeneratedRoutine}
                      className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-xs ${
                        savedNotice
                          ? 'bg-[var(--wger-success)]'
                          : 'bg-[var(--wger-primary)] hover:bg-[var(--wger-primary-hover)]'
                      }`}
                    >
                      {savedNotice ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Saved to Routines</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          <span>Save Routine</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="rounded-xl bg-[var(--wger-accent-soft)] px-3 py-2 text-xs text-[var(--wger-accent)]">
                    <strong>Overload Rule:</strong> {generatedPlan.progressionRule}
                  </div>

                  <div className="space-y-2.5">
                    {generatedPlan.days.map((day, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-3"
                      >
                        <div className="text-xs font-bold text-[var(--wger-text)]">
                          {day.name}
                        </div>
                        <ul className="mt-1.5 space-y-1 text-xs tabular-nums">
                          {day.slots.map((slot, sIdx) => (
                            <li
                              key={sIdx}
                              className="flex items-center justify-between text-[var(--wger-muted)]"
                            >
                              <span className="font-medium text-[var(--wger-text)]">
                                {slot.exerciseName}
                              </span>
                              <span>
                                {slot.sets}×{slot.reps} ·{' '}
                                {slot.targetWeightKg > 0
                                  ? formatWeight(slot.targetWeightKg, unit)
                                  : 'BW'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="rounded-xl bg-[var(--wger-surface-muted)] p-3.5 text-xs text-[var(--wger-muted)]">
                Analyzes your last <strong className="text-[var(--wger-text)]">{sessions.length}</strong>{' '}
                logged workouts, 6-week tonnage trend, 30-day muscle-group balance, and top Epley 1RM PRs
                to suggest concrete next-session loads or a structured deload.
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-[var(--wger-muted)]">
                  Specific Question (optional)
                </span>
                <input
                  type="text"
                  placeholder="e.g. Should I push bench to 85 kg or deload before next block?"
                  value={analysisQuestion}
                  onChange={(e) => setAnalysisQuestion(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
                />
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={streaming}
                  data-testid="ai-analyze-progress-btn"
                  onClick={() => void handleAnalyzeProgress()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--wger-primary)] px-4 py-2.5 text-sm font-bold text-[var(--wger-on-primary)] disabled:opacity-60"
                >
                  {streaming ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Activity className="h-4 w-4" />
                  )}
                  <span>{streaming ? 'Analyzing History...' : 'Analyze Volume & PRs'}</span>
                </button>
                {streaming && (
                  <button
                    type="button"
                    data-testid="ai-cancel-stream-btn"
                    onClick={handleCancel}
                    className="flex items-center gap-1 rounded-xl border border-[var(--wger-border)] px-3 py-2.5 text-xs font-bold text-[var(--wger-danger)]"
                  >
                    <StopCircle className="h-4 w-4" />
                    <span>Stop</span>
                  </button>
                )}
              </div>

              {analysisReport && (
                <div className="space-y-3 rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[var(--wger-text)]">
                      {analysisReport.headline}
                    </h3>
                    <span
                      data-testid="ai-readiness-badge"
                      className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase ${
                        analysisReport.readiness === 'deload'
                          ? 'bg-[var(--wger-danger-soft)] text-[var(--wger-danger)]'
                          : analysisReport.readiness === 'maintain'
                            ? 'bg-[var(--wger-gold-soft)] text-[var(--wger-gold)]'
                            : 'bg-[var(--wger-success-soft)] text-[var(--wger-success)]'
                      }`}
                    >
                      {analysisReport.readiness}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--wger-muted)]">
                    {analysisReport.volumeSummary}
                  </p>

                  {analysisReport.targets.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wide text-[var(--wger-muted)]">
                        Next-Session Progression Targets
                      </div>
                      {analysisReport.targets.map((t, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 font-bold text-[var(--wger-text)]">
                            <span>{t.exerciseName}</span>
                            <span className="text-[var(--wger-accent)]">{t.nextTarget}</span>
                          </div>
                          {t.currentBest && (
                            <div className="mt-0.5 text-[var(--wger-muted)]">
                              Current: {t.currentBest}
                            </div>
                          )}
                          {t.rationale && (
                            <div className="mt-1 text-[var(--wger-muted)]">{t.rationale}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {analysisReport.muscleBalanceNotes.length > 0 && (
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wide text-[var(--wger-muted)]">
                        Muscle Balance Notes
                      </div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[var(--wger-text)]">
                        {analysisReport.muscleBalanceNotes.map((note, idx) => (
                          <li key={idx}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {analysisReport.recoveryTips.length > 0 && (
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wide text-[var(--wger-muted)]">
                        Recovery &amp; Deload Cues
                      </div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[var(--wger-text)]">
                        {analysisReport.recoveryTips.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {streaming && streamPreview && (
            <pre className="max-h-40 overflow-auto rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] p-3 font-mono text-[11px] whitespace-pre-wrap text-[var(--wger-muted)]">
              {streamPreview}
            </pre>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--wger-danger)]/40 bg-[var(--wger-danger-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--wger-danger)]"
            >
              {errorMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
