import {
  Activity,
  AlertCircle,
  Apple,
  BookOpen,
  ClipboardList,
  Dumbbell,
  LogOut,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  selectDefaultRepetitionUnitId,
  selectDefaultWeightUnitId,
  WgerApiClient,
  WgerApiError,
} from '../wger/api';
import type { WgerConnectionInfo, WgerLiveSnapshot } from '../wger/types';

type WgerTab = 'routines' | 'logs' | 'exercises' | 'weight' | 'nutrition';

interface WgerDashboardProps {
  readonly connection: WgerConnectionInfo;
  readonly snapshot: WgerLiveSnapshot | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly transientNotice: string | null;
  readonly weightDraft: string;
  readonly onWeightDraftChange: (value: string) => void;
  readonly onRefresh: () => Promise<void>;
  readonly onOpenAi: () => void;
  readonly onDisconnect: () => Promise<void>;
}

export function WgerDashboard({
  connection,
  snapshot,
  loading,
  error,
  transientNotice,
  weightDraft,
  onWeightDraftChange,
  onRefresh,
  onOpenAi,
  onDisconnect,
}: WgerDashboardProps) {
  const client = useMemo(
    () => new WgerApiClient({ proxyBaseUrl: connection.proxyBaseUrl }),
    [connection.proxyBaseUrl],
  );

  const [tab, setTab] = useState<WgerTab>('routines');
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [logMode, setLogMode] = useState<'none' | 'set' | 'weight'>('none');
  const [selectedExerciseId, setSelectedExerciseId] = useState('');
  const [reps, setReps] = useState('8');
  const [loadWeight, setLoadWeight] = useState('60');
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [mutationSuccess, setMutationSuccess] = useState<string | null>(null);

  const exerciseById = useMemo(
    () => new Map((snapshot?.exercises ?? []).map((e) => [e.id, e])),
    [snapshot?.exercises],
  );

  const filteredExercises = useMemo(() => {
    const needle = exerciseSearch.trim().toLowerCase();
    return (snapshot?.exercises ?? []).filter(
      (ex) =>
        !needle ||
        ex.name.toLowerCase().includes(needle) ||
        ex.category.toLowerCase().includes(needle) ||
        ex.muscles.some((m) => m.toLowerCase().includes(needle)),
    );
  }, [snapshot?.exercises, exerciseSearch]);

  const handleLogSet = async (event: FormEvent) => {
    event.preventDefault();
    const exerciseId = Number(selectedExerciseId || snapshot?.exercises[0]?.id || 0);
    if (!exerciseId || !confirmed) return;
    setBusy(true);
    setMutationError(null);
    setMutationSuccess(null);
    try {
      const created = await client.createWorkoutLog(
        {
          date: logDate,
          exercise: exerciseId,
          repetitions: Number(reps),
          weight: Number(loadWeight),
          weightUnit: selectDefaultWeightUnitId(
            snapshot?.weightUnits ?? [],
            snapshot?.profile.weightUnit ?? 'kg',
          ),
          repetitionsUnit: selectDefaultRepetitionUnitId(snapshot?.repetitionUnits ?? []),
          routine: snapshot?.routines[0]?.id ?? null,
        },
        true,
      );
      setConfirmed(false);
      setLogMode('none');
      setMutationSuccess(
        `Logged set #${created.id} (${created.weight ?? loadWeight} × ${created.repetitions ?? reps}) on wger.`,
      );
      await onRefresh();
    } catch (err) {
      setMutationError(
        err instanceof WgerApiError
          ? `wger API error (${err.statusCode}): ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Unable to log workout set.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogWeight = async (event: FormEvent) => {
    event.preventDefault();
    const numericWeight = Number(weightDraft);
    if (!Number.isFinite(numericWeight) || numericWeight <= 0 || !confirmed) return;
    setBusy(true);
    setMutationError(null);
    setMutationSuccess(null);
    try {
      const created = await client.createWeightEntry(
        { date: logDate, weight: numericWeight },
        true,
      );
      onWeightDraftChange('');
      setConfirmed(false);
      setLogMode('none');
      setMutationSuccess(
        `Logged body weight ${created.weight} ${snapshot?.profile.weightUnit ?? 'kg'} on wger.`,
      );
      await onRefresh();
    } catch (err) {
      setMutationError(
        err instanceof WgerApiError
          ? `wger API error (${err.statusCode}): ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Unable to log weight entry.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      style={{ backgroundColor: 'var(--wger-canvas)', color: 'var(--wger-text)' }}
    >
      <header
        className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3"
        style={{ backgroundColor: 'var(--wger-surface)', borderColor: 'var(--wger-border)' }}
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
            style={{ backgroundColor: 'var(--wger-primary)' }}
          >
            <Dumbbell className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">{connection.label}</span>
              {snapshot?.profile ? (
                <span
                  className="rounded-full px-2 py-0.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--wger-accent-soft)',
                    color: 'var(--wger-accent)',
                  }}
                >
                  {snapshot.profile.username} · {snapshot.profile.weightUnit}
                </span>
              ) : null}
            </div>
            <p className="text-[11px]" style={{ color: 'var(--wger-muted)' }}>
              {connection.serverOrigin} · In-memory health isolation active
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50"
            style={{ borderColor: 'var(--wger-border)' }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmed(false);
              setSelectedExerciseId(String(snapshot?.exercises[0]?.id ?? ''));
              setLogMode((m) => (m === 'set' ? 'none' : 'set'));
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--wger-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Log Set
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmed(false);
              setLogMode((m) => (m === 'weight' ? 'none' : 'weight'));
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ borderColor: 'var(--wger-border)' }}
          >
            <Scale className="h-3.5 w-3.5" />
            Log Weight
          </button>
          <button
            type="button"
            onClick={onOpenAi}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--wger-accent-soft)',
              borderColor: 'var(--wger-accent)',
              color: 'var(--wger-accent)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Coach
          </button>
          <button
            type="button"
            onClick={() => void onDisconnect()}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ borderColor: 'var(--wger-border)', color: 'var(--wger-danger)' }}
          >
            <LogOut className="h-3.5 w-3.5" />
            Disconnect
          </button>
        </div>
      </header>

      {transientNotice ? (
        <div
          className="border-b px-5 py-2 text-xs"
          style={{ backgroundColor: 'var(--wger-gold-soft)', borderColor: 'var(--wger-gold)' }}
        >
          {transientNotice}
        </div>
      ) : null}

      {error || mutationError ? (
        <div
          role="alert"
          className="flex items-center gap-2 border-b px-5 py-2 text-xs"
          style={{
            backgroundColor: 'var(--wger-danger-soft)',
            borderColor: 'var(--wger-danger)',
            color: 'var(--wger-danger)',
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{mutationError ?? error}</span>
        </div>
      ) : null}

      {mutationSuccess ? (
        <div
          className="border-b px-5 py-2 text-xs"
          style={{
            backgroundColor: 'var(--wger-success-soft)',
            borderColor: 'var(--wger-success)',
            color: 'var(--wger-success)',
          }}
        >
          {mutationSuccess}
        </div>
      ) : null}

      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5"
        style={{ backgroundColor: 'var(--wger-surface-muted)', borderColor: 'var(--wger-border)' }}
      >
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'routines', label: `Routines (${snapshot?.routines.length ?? 0})`, icon: ClipboardList },
              { id: 'logs', label: `Set Logs (${snapshot?.workoutLogs.length ?? 0})`, icon: Activity },
              { id: 'exercises', label: `Exercises (${snapshot?.exercises.length ?? 0})`, icon: BookOpen },
              { id: 'weight', label: `Weight (${snapshot?.weightEntries.length ?? 0})`, icon: Scale },
              { id: 'nutrition', label: `Nutrition (${snapshot?.nutritionPlans.length ?? 0})`, icon: Apple },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
                style={
                  active
                    ? { backgroundColor: 'var(--wger-primary)', color: '#ffffff' }
                    : { color: 'var(--wger-muted)' }
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === 'exercises' ? (
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5"
              style={{ color: 'var(--wger-muted)' }}
            />
            <input
              type="search"
              value={exerciseSearch}
              onChange={(e) => setExerciseSearch(e.target.value)}
              placeholder="Search wger exercises..."
              className="rounded-lg border py-1.5 pr-3 pl-8 text-xs outline-none"
              style={{ backgroundColor: 'var(--wger-surface)', borderColor: 'var(--wger-border)' }}
            />
          </div>
        ) : null}
      </div>

      {logMode === 'set' ? (
        <form
          onSubmit={(e) => void handleLogSet(e)}
          className="border-b px-5 py-4"
          style={{ backgroundColor: 'var(--wger-surface)', borderColor: 'var(--wger-border)' }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold">Log Workout Set (POST /api/v2/workoutlog/)</span>
            <button type="button" onClick={() => setLogMode('none')} className="text-xs">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <select
              aria-label="Exercise"
              value={selectedExerciseId}
              onChange={(e) => setSelectedExerciseId(e.target.value)}
              className="rounded-lg border px-2.5 py-1.5 text-xs sm:col-span-2"
              style={{ borderColor: 'var(--wger-border)' }}
            >
              {(snapshot?.exercises ?? []).map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.5"
              min="0"
              required
              value={loadWeight}
              onChange={(e) => setLoadWeight(e.target.value)}
              placeholder="Weight"
              className="rounded-lg border px-2.5 py-1.5 text-xs"
              style={{ borderColor: 'var(--wger-border)' }}
            />
            <input
              type="number"
              min="1"
              required
              value={reps}
              onChange={(e) => setReps(e.target.value)}
              placeholder="Reps"
              className="rounded-lg border px-2.5 py-1.5 text-xs"
              style={{ borderColor: 'var(--wger-border)' }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              Confirm logging set to {connection.serverOrigin}
            </label>
            <button
              type="submit"
              disabled={busy || !confirmed || (snapshot?.exercises.length ?? 0) === 0}
              className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--wger-primary)' }}
            >
              {busy ? 'Logging...' : 'Save Set'}
            </button>
          </div>
        </form>
      ) : null}

      {logMode === 'weight' ? (
        <form
          onSubmit={(e) => void handleLogWeight(e)}
          className="border-b px-5 py-4"
          style={{ backgroundColor: 'var(--wger-surface)', borderColor: 'var(--wger-border)' }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold">
              Log Body Weight (POST /api/v2/weightentry/)
            </span>
            <button type="button" onClick={() => setLogMode('none')} className="text-xs">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="number"
              step="0.1"
              min="20"
              max="350"
              required
              value={weightDraft}
              onChange={(e) => onWeightDraftChange(e.target.value)}
              placeholder={`Body weight (${snapshot?.profile.weightUnit ?? 'kg'})`}
              className="rounded-lg border px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--wger-border)' }}
            />
            <input
              type="date"
              required
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              className="rounded-lg border px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--wger-border)' }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              Confirm logging body weight to {connection.serverOrigin}
            </label>
            <button
              type="submit"
              disabled={busy || !confirmed || !weightDraft.trim()}
              className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--wger-primary)' }}
            >
              {busy ? 'Saving...' : 'Save Weight'}
            </button>
          </div>
        </form>
      ) : null}

      <main className="min-h-0 flex-1 overflow-y-auto p-5">
        {tab === 'routines' ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(snapshot?.routines ?? []).map((r) => (
              <div
                key={r.id}
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: 'var(--wger-surface)',
                  borderColor: 'var(--wger-border)',
                }}
              >
                <h3 className="text-sm font-semibold">{r.name}</h3>
                {r.description ? (
                  <p className="mt-1 text-xs" style={{ color: 'var(--wger-muted)' }}>
                    {r.description}
                  </p>
                ) : null}
                <p className="mt-2 text-[11px]" style={{ color: 'var(--wger-muted)' }}>
                  Window: {r.start ?? '—'} → {r.end ?? '—'}
                </p>
              </div>
            ))}
            {!loading && (snapshot?.routines.length ?? 0) === 0 ? (
              <p className="col-span-full py-10 text-center text-xs" style={{ color: 'var(--wger-muted)' }}>
                No routines returned by wger.
              </p>
            ) : null}
          </div>
        ) : null}

        {tab === 'logs' ? (
          <div className="space-y-2">
            {(snapshot?.workoutLogs ?? []).map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs"
                style={{
                  backgroundColor: 'var(--wger-surface)',
                  borderColor: 'var(--wger-border)',
                }}
              >
                <div>
                  <span className="font-semibold">
                    {exerciseById.get(l.exercise)?.name ?? `Exercise #${l.exercise}`}
                  </span>
                  <span className="ml-2" style={{ color: 'var(--wger-muted)' }}>
                    {l.date.slice(0, 10)}
                  </span>
                </div>
                <div className="tabular-nums font-medium">
                  {l.weight ?? 0} {snapshot?.profile.weightUnit ?? 'kg'} × {l.repetitions ?? 0} reps
                </div>
              </div>
            ))}
            {!loading && (snapshot?.workoutLogs.length ?? 0) === 0 ? (
              <p className="py-10 text-center text-xs" style={{ color: 'var(--wger-muted)' }}>
                No workout logs returned by wger.
              </p>
            ) : null}
          </div>
        ) : null}

        {tab === 'exercises' ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredExercises.map((ex) => (
              <div
                key={ex.id}
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: 'var(--wger-surface)',
                  borderColor: 'var(--wger-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{ex.name}</h3>
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px]"
                    style={{
                      backgroundColor: 'var(--wger-surface-muted)',
                      color: 'var(--wger-muted)',
                    }}
                  >
                    {ex.category}
                  </span>
                </div>
                {ex.muscles.length > 0 ? (
                  <p className="mt-1 text-[11px]" style={{ color: 'var(--wger-muted)' }}>
                    Muscles: {ex.muscles.join(', ')}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'weight' ? (
          <div className="space-y-2">
            {(snapshot?.weightEntries ?? []).map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between rounded-xl border px-4 py-3 text-xs"
                style={{
                  backgroundColor: 'var(--wger-surface)',
                  borderColor: 'var(--wger-border)',
                }}
              >
                <span>{w.date.slice(0, 10)}</span>
                <span className="tabular-nums text-sm font-semibold">
                  {w.weight} {snapshot?.profile.weightUnit ?? 'kg'}
                </span>
              </div>
            ))}
            {!loading && (snapshot?.weightEntries.length ?? 0) === 0 ? (
              <p className="py-10 text-center text-xs" style={{ color: 'var(--wger-muted)' }}>
                No body weight logs returned by wger.
              </p>
            ) : null}
          </div>
        ) : null}

        {tab === 'nutrition' ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(snapshot?.nutritionPlans ?? []).map((n) => (
              <div
                key={n.id}
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: 'var(--wger-surface)',
                  borderColor: 'var(--wger-border)',
                }}
              >
                <h3 className="text-sm font-semibold">{n.description}</h3>
                <div
                  className="mt-2 flex flex-wrap gap-3 text-xs tabular-nums"
                  style={{ color: 'var(--wger-muted)' }}
                >
                  {n.goalEnergy !== null ? <span>{n.goalEnergy} kcal</span> : null}
                  {n.goalProtein !== null ? <span>P {n.goalProtein}g</span> : null}
                  {n.goalCarbohydrates !== null ? <span>C {n.goalCarbohydrates}g</span> : null}
                  {n.goalFat !== null ? <span>F {n.goalFat}g</span> : null}
                </div>
              </div>
            ))}
            {!loading && (snapshot?.nutritionPlans.length ?? 0) === 0 ? (
              <p className="col-span-full py-10 text-center text-xs" style={{ color: 'var(--wger-muted)' }}>
                No nutrition plans returned by wger.
              </p>
            ) : null}
          </div>
        ) : null}
      </main>
    </div>
  );
}
