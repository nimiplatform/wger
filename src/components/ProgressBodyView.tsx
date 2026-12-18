import { useMemo, useState } from 'react';
import {
  Download,
  RotateCcw,
  Scale,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Upload,
} from 'lucide-react';
import {
  CM_TO_IN,
  computeHistoricalPrMap,
  computeMuscleBalanceSummary,
  computeWeeklyVolumeSeries,
  computeWeightTrendStats,
  formatLength,
  formatVolume,
  formatWeight,
  getTodayIso,
  kgToUnit,
  unitToKg,
} from '../wger/strengthMath';
import type {
  BodyMetricEntry,
  WeightUnit,
  WorkoutSessionRecord,
} from '../wger/types';

export interface ProgressBodyViewProps {
  readonly sessions: readonly WorkoutSessionRecord[];
  readonly bodyMetrics: readonly BodyMetricEntry[];
  readonly unit: WeightUnit;
  readonly onAddMetric: (entry: Omit<BodyMetricEntry, 'id'>) => void;
  readonly onDeleteMetric: (entryId: string) => void;
  readonly onExportBackup: () => void;
  readonly onImportBackup: (rawJson: string) => void;
  readonly onResetStarter: () => void;
}

export function ProgressBodyView({
  sessions,
  bodyMetrics,
  unit,
  onAddMetric,
  onDeleteMetric,
  onExportBackup,
  onImportBackup,
  onResetStarter,
}: ProgressBodyViewProps) {
  const todayIso = getTodayIso();
  const [date, setDate] = useState(todayIso);
  const [weightInput, setWeightInput] = useState(() => {
    const latest = bodyMetrics[0]?.weightKg ?? 78;
    return String(kgToUnit(latest, unit));
  });
  const [bodyFatInput, setBodyFatInput] = useState('');
  const [waistInput, setWaistInput] = useState('');
  const [chestInput, setChestInput] = useState('');
  const [bicepsInput, setBicepsInput] = useState('');
  const [thighsInput, setThighsInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  const weightTrend = useMemo(
    () => computeWeightTrendStats(bodyMetrics, todayIso, 35),
    [bodyMetrics, todayIso],
  );

  const weeklyVolume = useMemo(
    () => computeWeeklyVolumeSeries(sessions, todayIso, 6),
    [sessions, todayIso],
  );

  const muscleBalance = useMemo(
    () => computeMuscleBalanceSummary(sessions, todayIso, 30),
    [sessions, todayIso],
  );

  const prBoard = useMemo(() => {
    const map = computeHistoricalPrMap(sessions);
    return [...map.values()].sort((a, b) => b.best1RmKg - a.best1RmKg).slice(0, 8);
  }, [sessions]);

  const toCm = (raw: string): number | undefined => {
    const num = Number.parseFloat(raw);
    if (!Number.isFinite(num) || num <= 0) return undefined;
    return unit === 'kg' ? Math.round(num * 10) / 10 : Math.round((num / CM_TO_IN) * 10) / 10;
  };

  const handleLogMetric = (e: React.FormEvent) => {
    e.preventDefault();
    const rawWeight = Number.parseFloat(weightInput);
    if (!Number.isFinite(rawWeight) || rawWeight <= 0) return;

    const bf = Number.parseFloat(bodyFatInput);
    onAddMetric({
      date: date || todayIso,
      weightKg: unitToKg(rawWeight, unit),
      ...(Number.isFinite(bf) && bf > 2 && bf < 65 ? { bodyFatPct: Math.round(bf * 10) / 10 } : {}),
      ...(toCm(waistInput) ? { waistCm: toCm(waistInput) } : {}),
      ...(toCm(chestInput) ? { chestCm: toCm(chestInput) } : {}),
      ...(toCm(bicepsInput) ? { bicepsCm: toCm(bicepsInput) } : {}),
      ...(toCm(thighsInput) ? { thighsCm: toCm(thighsInput) } : {}),
      ...(notesInput.trim() ? { notes: notesInput.trim() } : {}),
    });

    setBodyFatInput('');
    setWaistInput('');
    setChestInput('');
    setBicepsInput('');
    setThighsInput('');
    setNotesInput('');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportBackup(text);
      setBackupMessage('Backup restored successfully.');
    } catch (err) {
      setBackupMessage(err instanceof Error ? err.message : 'Failed to import backup.');
    }
    e.target.value = '';
  };

  // SVG geometry for Body Weight Trend chart
  const weightChart = useMemo(() => {
    const pts = weightTrend.entries;
    const width = 520;
    const height = 180;
    const padX = 36;
    const padY = 20;
    if (pts.length === 0) return null;

    const values = pts.map((p) => kgToUnit(p.weightKg, unit));
    const minV = Math.min(...values);
    const maxV = Math.max(...values);
    const span = Math.max(1, maxV - minV);
    const yMin = minV - span * 0.2;
    const yMax = maxV + span * 0.2;

    const coords = pts.map((p, idx) => {
      const x =
        pts.length === 1
          ? width / 2
          : padX + (idx / (pts.length - 1)) * (width - padX * 2);
      const val = kgToUnit(p.weightKg, unit);
      const y =
        height - padY - ((val - yMin) / Math.max(0.1, yMax - yMin)) * (height - padY * 2);
      return { x, y, val, date: p.date };
    });

    const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPath = [
      `M ${coords[0]!.x.toFixed(1)} ${(height - padY).toFixed(1)}`,
      ...coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`),
      `L ${coords[coords.length - 1]!.x.toFixed(1)} ${(height - padY).toFixed(1)}`,
      'Z',
    ].join(' ');

    return { width, height, padX, padY, coords, polyline, areaPath, yMin, yMax };
  }, [weightTrend.entries, unit]);

  const maxWeeklyVolumeKg = useMemo(
    () => Math.max(1, ...weeklyVolume.map((w) => w.totalVolumeKg)),
    [weeklyVolume],
  );

  const lengthUnit = unit === 'kg' ? 'cm' : 'in';

  return (
    <div data-testid="progress-body-view" className="space-y-6">
      {/* Charts Grid: Body Weight SVG + Weekly Training Volume SVG */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 30-Day Body Weight Trend SVG Chart */}
        <section
          data-testid="chart-body-weight"
          className="rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-5 shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-base font-bold text-[var(--wger-text)]">
                <Scale className="h-4 w-4 text-[var(--wger-primary)]" />
                30-Day Body Weight Trend
              </h2>
              <p className="text-xs text-[var(--wger-muted)]">
                {weightTrend.entries.length} weigh-ins recorded
              </p>
            </div>
            {weightTrend.latestKg !== null && (
              <div className="text-right tabular-nums">
                <div className="text-lg font-extrabold text-[var(--wger-text)]">
                  {formatWeight(weightTrend.latestKg, unit)}
                </div>
                {weightTrend.deltaKg !== null && (
                  <div
                    className={`inline-flex items-center gap-1 text-xs font-bold ${
                      weightTrend.deltaKg <= 0
                        ? 'text-[var(--wger-success)]'
                        : 'text-[var(--wger-accent)]'
                    }`}
                  >
                    {weightTrend.deltaKg <= 0 ? (
                      <TrendingDown className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingUp className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {weightTrend.deltaKg > 0 ? '+' : ''}
                      {kgToUnit(Math.abs(weightTrend.deltaKg), unit) *
                        (weightTrend.deltaKg < 0 ? -1 : 1)}{' '}
                      {unit}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {weightChart ? (
            <svg
              viewBox={`0 0 ${weightChart.width} ${weightChart.height}`}
              role="img"
              aria-label="30-day body weight trend chart"
              className="mt-4 h-48 w-full overflow-visible"
            >
              <defs>
                <linearGradient id="wgerWeightFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--wger-accent)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--wger-accent)" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {/* Horizontal Gridlines */}
              {[0, 0.5, 1].map((t) => {
                const y =
                  weightChart.padY + t * (weightChart.height - weightChart.padY * 2);
                const labelVal =
                  weightChart.yMax - t * (weightChart.yMax - weightChart.yMin);
                return (
                  <g key={t}>
                    <line
                      x1={weightChart.padX}
                      y1={y}
                      x2={weightChart.width - weightChart.padX}
                      y2={y}
                      stroke="var(--wger-border)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={weightChart.padX - 6}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="10"
                      fill="var(--wger-muted)"
                    >
                      {labelVal.toFixed(1)}
                    </text>
                  </g>
                );
              })}

              <path d={weightChart.areaPath} fill="url(#wgerWeightFill)" />
              <polyline
                fill="none"
                stroke="var(--wger-accent)"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={weightChart.polyline}
              />

              {weightChart.coords.map((pt, idx) => (
                <g key={pt.date + idx}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="3.5"
                    fill="var(--wger-surface)"
                    stroke="var(--wger-accent)"
                    strokeWidth="2"
                  >
                    <title>{`${pt.date}: ${pt.val} ${unit}`}</title>
                  </circle>
                  {(idx === 0 || idx === weightChart.coords.length - 1) && (
                    <text
                      x={pt.x}
                      y={weightChart.height - 3}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--wger-muted)"
                    >
                      {pt.date.slice(5)}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          ) : (
            <div className="mt-4 rounded-xl bg-[var(--wger-canvas)] p-6 text-center text-xs text-[var(--wger-muted)]">
              Log body weight entries below to populate your trend chart.
            </div>
          )}
        </section>

        {/* Weekly Training Volume SVG Bar Chart */}
        <section
          data-testid="chart-weekly-volume"
          className="rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-5 shadow-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--wger-text)]">
                Weekly Training Volume
              </h2>
              <p className="text-xs text-[var(--wger-muted)]">
                6-week tonnage progression ({unit})
              </p>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-lg font-extrabold text-[var(--wger-primary)]">
                {formatVolume(
                  weeklyVolume[weeklyVolume.length - 1]?.totalVolumeKg ?? 0,
                  unit,
                )}
              </div>
              <div className="text-xs text-[var(--wger-muted)]">
                {weeklyVolume[weeklyVolume.length - 1]?.sessionCount ?? 0} sessions this week
              </div>
            </div>
          </div>

          <svg
            viewBox="0 0 520 180"
            role="img"
            aria-label="Weekly training volume bar chart"
            className="mt-4 h-48 w-full overflow-visible"
          >
            {weeklyVolume.map((wk, idx) => {
              const slotW = 500 / Math.max(1, weeklyVolume.length);
              const barW = Math.min(44, slotW * 0.56);
              const x = 10 + idx * slotW + (slotW - barW) / 2;
              const maxH = 122;
              const barH =
                wk.totalVolumeKg > 0
                  ? Math.max(8, (wk.totalVolumeKg / maxWeeklyVolumeKg) * maxH)
                  : 4;
              const y = 148 - barH;
              const isLatest = idx === weeklyVolume.length - 1;
              const displayK =
                unit === 'kg'
                  ? `${(wk.totalVolumeKg / 1000).toFixed(1)}k`
                  : `${((wk.totalVolumeKg * 2.2046226218) / 1000).toFixed(1)}k`;

              return (
                <g key={wk.weekStartIso}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx="6"
                    fill={isLatest ? 'var(--wger-primary)' : 'var(--wger-accent)'}
                    opacity={isLatest ? 1 : 0.65}
                  >
                    <title>{`${wk.weekLabel}: ${formatVolume(wk.totalVolumeKg, unit)} (${wk.sessionCount} sessions)`}</title>
                  </rect>
                  <text
                    x={x + barW / 2}
                    y={y - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="var(--wger-text)"
                  >
                    {wk.totalVolumeKg > 0 ? displayK : '0'}
                  </text>
                  <text
                    x={x + barW / 2}
                    y={168}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--wger-muted)"
                  >
                    {wk.weekLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>
      </div>

      {/* Muscle Group Balance + All-Time PR Board */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section
          data-testid="chart-muscle-balance"
          className="rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-5 shadow-xs lg:col-span-6"
        >
          <h2 className="text-base font-bold text-[var(--wger-text)]">
            30-Day Muscle-Group Balance
          </h2>
          <p className="text-xs text-[var(--wger-muted)]">
            Completed working sets &amp; tonnage distribution across primary muscle groups
          </p>

          <div className="mt-4 space-y-3">
            {muscleBalance.map((item) => (
              <div key={item.muscleGroup} className="space-y-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-bold text-[var(--wger-text)]">
                    {item.muscleGroup}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--wger-muted)]">
                      {item.completedSets} sets · {formatVolume(item.totalVolumeKg, unit)}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        item.status === 'low'
                          ? 'bg-[var(--wger-danger-soft)] text-[var(--wger-danger)]'
                          : item.status === 'high'
                            ? 'bg-[var(--wger-accent-soft)] text-[var(--wger-accent)]'
                            : 'bg-[var(--wger-success-soft)] text-[var(--wger-success)]'
                      }`}
                    >
                      {item.sharePct}%
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--wger-surface-muted)]">
                  <div
                    className="h-full rounded-full bg-[var(--wger-primary)] transition-all"
                    style={{ width: `${Math.min(100, Math.max(2, item.sharePct * 2.5))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section
          data-testid="pr-board-list"
          className="rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-5 shadow-xs lg:col-span-6"
        >
          <h2 className="flex items-center gap-1.5 text-base font-bold text-[var(--wger-text)]">
            <Trophy className="h-4 w-4 text-[var(--wger-gold)]" />
            All-Time Personal Records (Epley 1RM)
          </h2>
          <p className="text-xs text-[var(--wger-muted)]">
            Automatically calculated from every logged working set
          </p>

          <div className="mt-4 divide-y divide-[var(--wger-border)]">
            {prBoard.length === 0 ? (
              <p className="py-4 text-xs text-[var(--wger-muted)]">
                Complete weighted sets to establish personal records.
              </p>
            ) : (
              prBoard.map((pr) => (
                <div
                  key={pr.exerciseId}
                  className="flex items-center justify-between gap-2 py-2.5 text-sm tabular-nums"
                >
                  <div>
                    <div className="font-semibold text-[var(--wger-text)]">
                      {pr.exerciseName}
                    </div>
                    <div className="text-xs text-[var(--wger-muted)]">
                      {pr.muscleGroup} · Best: {formatWeight(pr.bestWeightKg, unit)} ×{' '}
                      {pr.bestReps} ({pr.achievedDate})
                    </div>
                  </div>
                  <span className="rounded-lg bg-[var(--wger-gold-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--wger-gold)]">
                    {formatWeight(pr.best1RmKg, unit)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Body Weight & Measurements Logger + History */}
      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleLogMetric}
          className="rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-5 shadow-xs lg:col-span-5"
        >
          <h2 className="text-base font-bold text-[var(--wger-text)]">
            Log Body Weight &amp; Measurements
          </h2>
          <p className="mt-0.5 text-xs text-[var(--wger-muted)]">
            Track morning weight, body fat %, and circumference changes locally.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-[var(--wger-muted)]">Date</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--wger-muted)]">
                Weight ({unit}) *
              </span>
              <input
                type="number"
                step="0.1"
                min="20"
                required
                data-testid="metric-weight-input"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--wger-muted)]">
                Body Fat (%)
              </span>
              <input
                type="number"
                step="0.1"
                min="3"
                max="60"
                data-testid="metric-bodyfat-input"
                placeholder="15.5"
                value={bodyFatInput}
                onChange={(e) => setBodyFatInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--wger-muted)]">
                Waist ({lengthUnit})
              </span>
              <input
                type="number"
                step="0.1"
                data-testid="metric-waist-input"
                placeholder={unit === 'kg' ? '83.0' : '32.7'}
                value={waistInput}
                onChange={(e) => setWaistInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--wger-muted)]">
                Chest ({lengthUnit})
              </span>
              <input
                type="number"
                step="0.1"
                placeholder={unit === 'kg' ? '102.5' : '40.4'}
                value={chestInput}
                onChange={(e) => setChestInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--wger-muted)]">
                Biceps ({lengthUnit})
              </span>
              <input
                type="number"
                step="0.1"
                placeholder={unit === 'kg' ? '37.6' : '14.8'}
                value={bicepsInput}
                onChange={(e) => setBicepsInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--wger-muted)]">
                Thighs ({lengthUnit})
              </span>
              <input
                type="number"
                step="0.1"
                placeholder={unit === 'kg' ? '59.5' : '23.4'}
                value={thighsInput}
                onChange={(e) => setThighsInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--wger-muted)]">Notes</span>
              <input
                type="text"
                placeholder="Morning fasted"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--wger-border)] bg-[var(--wger-canvas)] px-3 py-2 text-sm text-[var(--wger-text)]"
              />
            </label>
          </div>

          <button
            type="submit"
            data-testid="metric-log-submit-btn"
            className="mt-4 w-full rounded-xl bg-[var(--wger-primary)] py-2.5 text-sm font-bold text-[var(--wger-on-primary)] hover:bg-[var(--wger-primary-hover)]"
          >
            Log Measurement
          </button>
        </form>

        <section className="rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] p-5 shadow-xs lg:col-span-7">
          <h2 className="text-base font-bold text-[var(--wger-text)]">
            Recent Weigh-Ins &amp; Tape Log
          </h2>
          <div className="mt-3 max-h-80 overflow-x-auto overflow-y-auto">
            <table
              data-testid="body-metrics-table"
              className="w-full min-w-[480px] border-collapse text-left text-xs tabular-nums"
            >
              <thead>
                <tr className="border-b border-[var(--wger-border)] text-[11px] font-bold uppercase text-[var(--wger-muted)]">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Weight</th>
                  <th className="py-2 pr-3">Body Fat</th>
                  <th className="py-2 pr-3">Waist</th>
                  <th className="py-2 pr-3">Chest / Arms</th>
                  <th className="py-2 text-right"> </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--wger-border)]/70">
                {bodyMetrics.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 pr-3 font-semibold text-[var(--wger-text)]">
                      {m.date}
                    </td>
                    <td className="py-2 pr-3 font-bold text-[var(--wger-primary)]">
                      {formatWeight(m.weightKg, unit)}
                    </td>
                    <td className="py-2 pr-3 text-[var(--wger-muted)]">
                      {m.bodyFatPct !== undefined ? `${m.bodyFatPct}%` : '—'}
                    </td>
                    <td className="py-2 pr-3 text-[var(--wger-muted)]">
                      {m.waistCm !== undefined ? formatLength(m.waistCm, unit) : '—'}
                    </td>
                    <td className="py-2 pr-3 text-[var(--wger-muted)]">
                      {[
                        m.chestCm !== undefined ? `C ${formatLength(m.chestCm, unit)}` : null,
                        m.bicepsCm !== undefined ? `B ${formatLength(m.bicepsCm, unit)}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        aria-label={`Delete body metric on ${m.date}`}
                        onClick={() => onDeleteMetric(m.id)}
                        className="rounded p-1 text-[var(--wger-muted)] hover:text-[var(--wger-danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Local Data Backup & Restore */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--wger-border)] bg-[var(--wger-surface)] px-5 py-4 shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-[var(--wger-text)]">
            Backup &amp; Restore Local Workout Data
          </h3>
          <p className="text-xs text-[var(--wger-muted)]">
            {backupMessage ??
              'All routines, logged sets, custom exercises, and body metrics stay locally in your browser.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="export-backup-btn"
            onClick={onExportBackup}
            className="flex items-center gap-1.5 rounded-xl border border-[var(--wger-border)] bg-[var(--wger-surface-muted)] px-3 py-1.5 text-xs font-bold text-[var(--wger-text)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>

          <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--wger-border)] bg-[var(--wger-surface-muted)] px-3 py-1.5 text-xs font-bold text-[var(--wger-text)]">
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON</span>
            <input
              type="file"
              accept="application/json,.json"
              data-testid="import-backup-input"
              onChange={handleImportFile}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => {
              onResetStarter();
              setBackupMessage('Restored starter routines and 30-day demo history.');
            }}
            className="flex items-center gap-1.5 rounded-xl border border-[var(--wger-border)] px-3 py-1.5 text-xs font-semibold text-[var(--wger-muted)] hover:text-[var(--wger-danger)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Starter Data</span>
          </button>
        </div>
      </section>
    </div>
  );
}
