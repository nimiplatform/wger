import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import { BUILTIN_EXERCISES } from '../wger/exerciseCatalog';
import {
  computeHistoricalPrMap,
  computeMuscleBalanceSummary,
  computeWeeklyVolumeSeries,
  createId,
  formatVolume,
  formatWeight,
  getTodayIso,
  unitToKg,
} from '../wger/strengthMath';
import type {
  EquipmentType,
  Exercise,
  Routine,
  RoutineDay,
  RoutineExerciseSlot,
  WeightUnit,
  WorkoutSessionRecord,
} from '../wger/types';
import {
  guardNimiRuntime,
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  type NimiRequireRuntimeBlockedResult,
} from './runtime';

export const TRAINER_SLOT_ID = 'trainer';

export type TrainingGoal =
  | 'Hypertrophy'
  | 'Strength'
  | 'Powerbuilding'
  | 'Athletic Conditioning'
  | 'Home Minimalist';

export interface GeneratedRoutineSlot {
  readonly exerciseName: string;
  readonly matchedExerciseId: string;
  readonly sets: number;
  readonly reps: string;
  readonly targetWeightKg: number;
  readonly restSec: number;
  readonly note: string;
}

export interface GeneratedRoutineDay {
  readonly name: string;
  readonly focus: string;
  readonly slots: readonly GeneratedRoutineSlot[];
}

export interface GeneratedRoutinePlan {
  readonly name: string;
  readonly description: string;
  readonly daysPerWeek: number;
  readonly progressionRule: string;
  readonly days: readonly GeneratedRoutineDay[];
}

export interface ProgressionTarget {
  readonly exerciseName: string;
  readonly currentBest: string;
  readonly nextTarget: string;
  readonly rationale: string;
}

export interface ProgressAnalysisReport {
  readonly readiness: 'progress' | 'maintain' | 'deload';
  readonly headline: string;
  readonly volumeSummary: string;
  readonly targets: readonly ProgressionTarget[];
  readonly muscleBalanceNotes: readonly string[];
  readonly recoveryTips: readonly string[];
}

export type RoutineBuildOutcome =
  | { readonly status: 'completed'; readonly plan: GeneratedRoutinePlan; readonly rawText: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

export type ProgressAnalysisOutcome =
  | {
      readonly status: 'completed';
      readonly report: ProgressAnalysisReport;
      readonly rawText: string;
    }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

type RawStreamOutcome =
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

async function runTrainerTextStream(input: {
  readonly feature: string;
  readonly messages: NimiLocalAppTextMessage[];
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<RawStreamOutcome> {
  const guard = await guardNimiRuntime({
    feature: input.feature,
    action: 'ai',
    slotId: TRAINER_SLOT_ID,
  });
  if (!guard.ok) {
    return { status: 'connection-required', blocked: guard };
  }

  const scope = guard.scope;
  if (scope.signal.aborted || input.signal?.aborted) {
    return { status: 'cancelled', partialText: '' };
  }

  let cancelled = false;
  let streamCancel: (() => Promise<void>) | null = null;
  const triggerCancel = () => {
    if (cancelled) return;
    cancelled = true;
    void streamCancel?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(triggerCancel);
  const onCallerAbort = () => triggerCancel();
  const onScopeAbort = () => triggerCancel();
  input.signal?.addEventListener('abort', onCallerAbort, { once: true });
  scope.signal.addEventListener('abort', onScopeAbort, { once: true });

  let accumulated = '';
  let sawTerminal = false;

  try {
    const turnInput: NimiLocalAppTextTurnInput = {
      selection: { slotId: TRAINER_SLOT_ID },
      messages: input.messages,
      ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
      ...(input.maxTokens !== undefined ? { maxTokens: input.maxTokens } : {}),
    };

    const stream = await scope.client.ai.text.streamTurn(turnInput);
    streamCancel = () => stream.cancel();

    if (cancelled || scope.signal.aborted || input.signal?.aborted) {
      await stream.cancel().catch(() => undefined);
      return { status: 'cancelled', partialText: accumulated };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (cancelled || scope.signal.aborted || input.signal?.aborted) {
        await stream.cancel().catch(() => undefined);
        return { status: 'cancelled', partialText: accumulated };
      }
      if (event.type === 'delta') {
        accumulated += event.text;
        input.onDelta?.(event.text, accumulated);
      } else if (event.type === 'completed') {
        sawTerminal = true;
        return { status: 'completed', text: accumulated };
      } else if (event.type === 'failed') {
        sawTerminal = true;
        const message = event.actionHint
          ? `${event.reasonCode}: ${event.actionHint}`
          : `AI generation failed (${event.reasonCode})`;
        return { status: 'failed', message, partialText: accumulated };
      }
    }

    if (!sawTerminal) {
      if (cancelled) {
        return { status: 'cancelled', partialText: accumulated };
      }
      if (accumulated.trim().length > 0) {
        return { status: 'completed', text: accumulated };
      }
      return {
        status: 'failed',
        message: 'Stream ended before returning text.',
        partialText: accumulated,
      };
    }

    return { status: 'completed', text: accumulated };
  } catch (error) {
    if (cancelled || scope.signal.aborted || input.signal?.aborted) {
      return { status: 'cancelled', partialText: accumulated };
    }
    if (isNimiConnectionRequiredResult(error)) {
      return { status: 'connection-required', blocked: error };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      partialText: accumulated,
    };
  } finally {
    unregister();
    input.signal?.removeEventListener('abort', onCallerAbort);
    scope.signal.removeEventListener('abort', onScopeAbort);
  }
}

export function extractJsonValue(rawText: string): unknown {
  const fencedMatches = [...rawText.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (const match of fencedMatches) {
    const body = match[1]?.trim();
    if (!body) continue;
    try {
      return JSON.parse(body);
    } catch {
      // Try next code fence.
    }
  }

  const trimmed = rawText.trim();
  const objStart = trimmed.indexOf('{');
  const arrStart = trimmed.indexOf('[');
  const candidates: string[] = [];
  if (objStart >= 0 && trimmed.lastIndexOf('}') > objStart) {
    candidates.push(trimmed.slice(objStart, trimmed.lastIndexOf('}') + 1));
  }
  if (arrStart >= 0 && trimmed.lastIndexOf(']') > arrStart) {
    candidates.push(trimmed.slice(arrStart, trimmed.lastIndexOf(']') + 1));
  }
  candidates.sort((a, b) => b.length - a.length);

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Continue trying fallback candidates.
    }
  }

  return null;
}

function normalizeKey(text: string): string {
  return text.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function matchCatalogExercise(
  name: string,
  catalog: readonly Exercise[] = BUILTIN_EXERCISES,
): Exercise {
  const needle = normalizeKey(name);
  if (needle) {
    const exact = catalog.find((e) => normalizeKey(e.name) === needle);
    if (exact) return exact;

    const substring = catalog.find((e) => {
      const key = normalizeKey(e.name);
      return key.includes(needle) || needle.includes(key);
    });
    if (substring) return substring;

    const needleTokens = needle.split(' ').filter((t) => t.length >= 3);
    let best: { exercise: Exercise; score: number } | null = null;
    for (const ex of catalog) {
      const exTokens = new Set(normalizeKey(ex.name).split(' '));
      let score = 0;
      for (const token of needleTokens) {
        if (exTokens.has(token)) score += 1;
      }
      if (score > 0 && (!best || score > best.score)) {
        best = { exercise: ex, score };
      }
    }
    if (best) return best.exercise;
  }

  return catalog[0] ?? BUILTIN_EXERCISES[0]!;
}

export function buildRoutineBuilderMessages(input: {
  readonly goal: TrainingGoal;
  readonly daysPerWeek: number;
  readonly equipment: readonly EquipmentType[];
  readonly unit: WeightUnit;
  readonly notes: string;
  readonly catalog: readonly Exercise[];
}): NimiLocalAppTextMessage[] {
  const filteredCatalog =
    input.equipment.length > 0
      ? input.catalog.filter((e) => input.equipment.includes(e.equipment))
      : input.catalog;
  const exerciseList = (filteredCatalog.length >= 8 ? filteredCatalog : input.catalog)
    .slice(0, 48)
    .map((e) => `${e.name} [${e.muscleGroup}, ${e.equipment}]`)
    .join('; ');

  const systemPrompt = [
    'You are wger AI Strength Coach, an evidence-based strength and hypertrophy programmer.',
    'Design a structured progressive-overload workout routine tailored to the user goal, schedule, and available equipment.',
    'Prefer exact exercise names from the provided wger exercise catalog whenever possible.',
    'Include 4-5 exercises per day and keep each note concise (under 12 words).',
    `Express targetWeight in ${input.unit}. Use 0 for unweighted bodyweight movements.`,
    'Respond ONLY with a single JSON object matching this exact schema (no prose outside JSON):',
    '{',
    '  "name": "Routine name (e.g. 4-Day Powerbuilding Upper/Lower)",',
    '  "description": "1-2 sentence overview of structure and focus",',
    '  "daysPerWeek": 4,',
    '  "progressionRule": "Concrete double-progression or linear overload rule",',
    '  "days": [',
    '    {',
    '      "name": "Day 1 — Upper Strength",',
    '      "focus": "Horizontal press & pull",',
    '      "exercises": [',
    '        {',
    '          "name": "Barbell Bench Press",',
    '          "sets": 4,',
    '          "reps": "6-8",',
    '          "targetWeight": 80,',
    '          "restSec": 150,',
    '          "note": "Add 2.5 kg once all 4 sets hit 8 reps"',
    '        }',
    '      ]',
    '    }',
    '  ]',
    '}',
  ].join('\n');

  const userLines = [
    `Primary Goal: ${input.goal}`,
    `Training Days per Week: ${input.daysPerWeek}`,
    `Available Equipment: ${input.equipment.length > 0 ? input.equipment.join(', ') : 'Full Gym'}`,
    `Preferred Unit: ${input.unit}`,
    input.notes.trim() ? `Athlete Notes & Constraints: ${input.notes.trim()}` : '',
    `Available wger Exercises: ${exerciseList}`,
  ].filter(Boolean);

  return [
    { role: 'system', text: systemPrompt },
    { role: 'user', text: userLines.join('\n') },
  ];
}

export function parseGeneratedRoutineOutput(
  rawText: string,
  options: {
    readonly unit?: WeightUnit;
    readonly defaultDaysPerWeek?: number;
    readonly catalog?: readonly Exercise[];
  } = {},
): GeneratedRoutinePlan | null {
  const unit = options.unit ?? 'kg';
  const catalog = options.catalog ?? BUILTIN_EXERCISES;
  const parsed = extractJsonValue(rawText);

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const rec = parsed as Record<string, unknown>;
    const rawDays = Array.isArray(rec.days) ? rec.days : [];
    const days: GeneratedRoutineDay[] = [];

    for (let i = 0; i < rawDays.length; i += 1) {
      const d = rawDays[i];
      if (!d || typeof d !== 'object') continue;
      const dRec = d as Record<string, unknown>;
      const dayName =
        typeof dRec.name === 'string' && dRec.name.trim()
          ? dRec.name.trim()
          : `Day ${i + 1}`;
      const focus = typeof dRec.focus === 'string' ? dRec.focus.trim() : 'Strength & Hypertrophy';
      const rawExercises = Array.isArray(dRec.exercises)
        ? dRec.exercises
        : Array.isArray(dRec.slots)
          ? dRec.slots
          : [];

      const slots: GeneratedRoutineSlot[] = [];
      for (const exItem of rawExercises) {
        if (!exItem || typeof exItem !== 'object') continue;
        const eRec = exItem as Record<string, unknown>;
        const rawName =
          typeof eRec.name === 'string'
            ? eRec.name.trim()
            : typeof eRec.exerciseName === 'string'
              ? eRec.exerciseName.trim()
              : '';
        if (!rawName) continue;

        const matched = matchCatalogExercise(rawName, catalog);
        const setsRaw =
          typeof eRec.sets === 'number'
            ? eRec.sets
            : Number.parseInt(String(eRec.sets ?? '3'), 10);
        const sets = Number.isFinite(setsRaw) ? Math.max(1, Math.min(10, Math.round(setsRaw))) : 3;
        const reps =
          typeof eRec.reps === 'string' && eRec.reps.trim()
            ? eRec.reps.trim()
            : typeof eRec.reps === 'number' && Number.isFinite(eRec.reps)
              ? String(Math.round(eRec.reps))
              : '8-10';

        const weightRaw =
          typeof eRec.targetWeightKg === 'number'
            ? eRec.targetWeightKg
            : typeof eRec.targetWeight === 'number'
              ? unitToKg(eRec.targetWeight, unit)
              : typeof eRec.weight === 'number'
                ? unitToKg(eRec.weight, unit)
                : matched.equipment === 'Bodyweight'
                  ? 0
                  : 40;
        const targetWeightKg = Number.isFinite(weightRaw) && weightRaw >= 0 ? Math.round(weightRaw * 10) / 10 : 0;

        const restRaw =
          typeof eRec.restSec === 'number'
            ? eRec.restSec
            : Number.parseInt(String(eRec.restSec ?? matched.defaultRestSec), 10);
        const restSec = Number.isFinite(restRaw)
          ? Math.max(30, Math.min(360, Math.round(restRaw)))
          : matched.defaultRestSec;

        const note = typeof eRec.note === 'string' ? eRec.note.trim() : '';

        slots.push({
          exerciseName: matched.name,
          matchedExerciseId: matched.id,
          sets,
          reps,
          targetWeightKg,
          restSec,
          note,
        });
      }

      if (slots.length > 0) {
        days.push({ name: dayName, focus, slots });
      }
    }

    if (days.length > 0) {
      const name =
        typeof rec.name === 'string' && rec.name.trim()
          ? rec.name.trim()
          : 'AI Progressive Overload Split';
      const description =
        typeof rec.description === 'string' && rec.description.trim()
          ? rec.description.trim()
          : 'Custom strength routine generated by wger AI Strength Coach.';
      const progressionRule =
        typeof rec.progressionRule === 'string' && rec.progressionRule.trim()
          ? rec.progressionRule.trim()
          : 'Use double progression: once all working sets hit the top of the rep range cleanly, add 2.5 kg (5 lb).';
      const daysPerWeekRaw =
        typeof rec.daysPerWeek === 'number' && Number.isFinite(rec.daysPerWeek)
          ? Math.round(rec.daysPerWeek)
          : options.defaultDaysPerWeek ?? days.length;

      return {
        name,
        description,
        daysPerWeek: Math.max(1, Math.min(7, daysPerWeekRaw)),
        progressionRule,
        days,
      };
    }
  }

  // Deterministic markdown fallback when model emits bullet lines like "- Barbell Bench Press: 4x8 @ 80kg"
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;

  const fallbackSlots: GeneratedRoutineSlot[] = [];
  for (const line of lines) {
    const m = line.match(
      /^[-*•\d.)\s]*([A-Za-z][A-Za-z0-9\s/-]{2,48}?)\s*[:-]\s*(\d+)\s*[x×]\s*([\d-]+)/i,
    );
    if (!m) continue;
    const matched = matchCatalogExercise(m[1]!, catalog);
    const sets = Math.max(1, Math.min(10, Number.parseInt(m[2]!, 10)));
    const reps = m[3]!;
    const weightMatch = line.match(/@\s*(\d+(?:\.\d+)?)\s*(kg|lb)?/i);
    const parsedWeight = weightMatch
      ? unitToKg(
          Number.parseFloat(weightMatch[1]!),
          (weightMatch[2]?.toLowerCase() as WeightUnit) || unit,
        )
      : matched.equipment === 'Bodyweight'
        ? 0
        : 40;

    fallbackSlots.push({
      exerciseName: matched.name,
      matchedExerciseId: matched.id,
      sets,
      reps,
      targetWeightKg: parsedWeight,
      restSec: matched.defaultRestSec,
      note: '',
    });
  }

  if (fallbackSlots.length === 0) return null;

  return {
    name: lines[0]!.replace(/^#+\s*|\*\*/g, '').slice(0, 64) || 'AI Strength Plan',
    description: 'Parsed progressive overload routine from AI Strength Coach.',
    daysPerWeek: options.defaultDaysPerWeek ?? 3,
    progressionRule: 'Add 2.5 kg (5 lb) when you complete all target sets and reps cleanly.',
    days: [
      {
        name: 'Day 1 — Full Training Session',
        focus: 'Strength & Hypertrophy',
        slots: fallbackSlots,
      },
    ],
  };
}

export function convertGeneratedPlanToRoutine(plan: GeneratedRoutinePlan): Routine {
  const days: RoutineDay[] = plan.days.map((day) => {
    const slots: RoutineExerciseSlot[] = day.slots.map((slot) => ({
      id: createId('slot'),
      exerciseId: slot.matchedExerciseId,
      sets: slot.sets,
      reps: slot.reps,
      targetWeightKg: slot.targetWeightKg,
      restSec: slot.restSec,
      ...(slot.note ? { note: slot.note } : {}),
    }));
    return {
      id: createId('day'),
      name: day.name,
      focus: day.focus,
      slots,
    };
  });

  return {
    id: createId('routine-ai'),
    name: plan.name,
    description: `${plan.description} ${plan.progressionRule}`.trim(),
    daysPerWeek: plan.daysPerWeek,
    source: 'ai-coach',
    createdAt: new Date().toISOString(),
    days,
  };
}

export async function streamBuildRoutine(input: {
  readonly goal: TrainingGoal;
  readonly daysPerWeek: number;
  readonly equipment: readonly EquipmentType[];
  readonly unit: WeightUnit;
  readonly notes: string;
  readonly catalog: readonly Exercise[];
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<RoutineBuildOutcome> {
  const messages = buildRoutineBuilderMessages(input);
  const result = await runTrainerTextStream({
    feature: 'AI Strength Routine Builder',
    messages,
    temperature: 0.4,
    maxTokens: 3200,
    signal: input.signal,
    onDelta: input.onDelta,
  });

  if (result.status !== 'completed') return result;

  const plan = parseGeneratedRoutineOutput(result.text, {
    unit: input.unit,
    defaultDaysPerWeek: input.daysPerWeek,
    catalog: input.catalog,
  });

  if (!plan) {
    return {
      status: 'failed',
      message: 'Could not parse a structured routine from model output. Try generating again.',
      partialText: result.text,
    };
  }

  return {
    status: 'completed',
    plan,
    rawText: result.text,
  };
}

export function buildProgressAnalysisMessages(input: {
  readonly sessions: readonly WorkoutSessionRecord[];
  readonly unit: WeightUnit;
  readonly question?: string;
  readonly todayIso?: string;
}): NimiLocalAppTextMessage[] {
  const todayIso = input.todayIso ?? getTodayIso();
  const weekly = computeWeeklyVolumeSeries(input.sessions, todayIso, 6);
  const muscleBalance = computeMuscleBalanceSummary(input.sessions, todayIso, 30);
  const prMap = computeHistoricalPrMap(input.sessions);
  const topPrs = [...prMap.values()]
    .sort((a, b) => b.best1RmKg - a.best1RmKg)
    .slice(0, 8);

  const recentLines = input.sessions.slice(0, 8).map(
    (s) =>
      `- ${s.date} | ${s.dayName} | ${s.durationMinutes} min | ${s.completedSets} sets | Volume ${formatVolume(s.totalVolumeKg, input.unit)} | PRs=${s.prCount} | Feel=${s.impression}`,
  );
  const weeklyLines = weekly.map(
    (w) => `- ${w.weekLabel}: ${formatVolume(w.totalVolumeKg, input.unit)} (${w.sessionCount} sessions, ${w.totalSets} sets)`,
  );
  const balanceLines = muscleBalance.map(
    (m) => `- ${m.muscleGroup}: ${m.completedSets} sets (${m.sharePct}%, ${m.status})`,
  );
  const prLines = topPrs.map(
    (p) =>
      `- ${p.exerciseName}: Epley 1RM ${formatWeight(p.best1RmKg, input.unit)} (best set ${formatWeight(p.bestWeightKg, input.unit)} × ${p.bestReps} on ${p.achievedDate})`,
  );

  const systemPrompt = [
    'You are wger AI Strength & Progression Coach.',
    'Analyze the athlete’s recent workout volume, session impressions, muscle-group balance, and Epley 1RM personal records.',
    'Recommend whether to "progress" (increase load/reps), "maintain" (consolidate technique), or "deload" (reduce volume/intensity for 1 week), and provide concrete next-session lift targets.',
    `Use ${input.unit} for all weight targets.`,
    'Respond ONLY with a single JSON object matching this exact schema:',
    '{',
    '  "readiness": "progress" | "maintain" | "deload",',
    '  "headline": "Short coaching headline",',
    '  "volumeSummary": "2-sentence review of weekly tonnage trend and fatigue signals",',
    '  "targets": [',
    '    {',
    '      "exerciseName": "Barbell Bench Press",',
    '      "currentBest": "82.5 kg × 7 (Est 1RM 101.8 kg)",',
    '      "nextTarget": "85 kg × 6 for 3 sets",',
    '      "rationale": "Strong recent session feel and steady progression"',
    '    }',
    '  ],',
    '  "muscleBalanceNotes": ["Observation about under- or over-trained groups"],',
    '  "recoveryTips": ["Actionable recovery or deload cue"]',
    '}',
  ].join('\n');

  const userLines = [
    `Today: ${todayIso}`,
    `Preferred Unit: ${input.unit}`,
    input.question?.trim() ? `Athlete Question: ${input.question.trim()}` : '',
    'Recent Workout Sessions:',
    recentLines.length > 0 ? recentLines.join('\n') : '- No sessions logged yet.',
    '\nWeekly Volume Trend (last 6 weeks):',
    weeklyLines.join('\n'),
    '\n30-Day Muscle Group Balance:',
    balanceLines.join('\n'),
    '\nTop Epley 1RM Personal Records:',
    prLines.length > 0 ? prLines.join('\n') : '- No PRs logged yet.',
  ].filter(Boolean);

  return [
    { role: 'system', text: systemPrompt },
    { role: 'user', text: userLines.join('\n') },
  ];
}

export function parseProgressAnalysisOutput(rawText: string): ProgressAnalysisReport {
  const parsed = extractJsonValue(rawText);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const rec = parsed as Record<string, unknown>;
    const rawReadiness =
      typeof rec.readiness === 'string' ? rec.readiness.trim().toLowerCase() : 'progress';
    const readiness: ProgressAnalysisReport['readiness'] =
      rawReadiness === 'deload' || rawReadiness === 'maintain' ? rawReadiness : 'progress';

    const headline =
      typeof rec.headline === 'string' && rec.headline.trim()
        ? rec.headline.trim()
        : readiness === 'deload'
          ? 'Schedule a Structured Deload Week'
          : readiness === 'maintain'
            ? 'Consolidate Load & Technique'
            : 'Cleared for Progressive Overload';

    const volumeSummary =
      typeof rec.volumeSummary === 'string' && rec.volumeSummary.trim()
        ? rec.volumeSummary.trim()
        : 'Training volume is tracking consistently across recent weeks.';

    const targets: ProgressionTarget[] = Array.isArray(rec.targets)
      ? rec.targets
          .map((t) => {
            if (!t || typeof t !== 'object') return null;
            const tr = t as Record<string, unknown>;
            const exerciseName = typeof tr.exerciseName === 'string' ? tr.exerciseName.trim() : '';
            const nextTarget = typeof tr.nextTarget === 'string' ? tr.nextTarget.trim() : '';
            if (!exerciseName || !nextTarget) return null;
            return {
              exerciseName,
              currentBest: typeof tr.currentBest === 'string' ? tr.currentBest.trim() : '',
              nextTarget,
              rationale: typeof tr.rationale === 'string' ? tr.rationale.trim() : '',
            };
          })
          .filter((x): x is ProgressionTarget => x !== null)
      : [];

    const muscleBalanceNotes = Array.isArray(rec.muscleBalanceNotes)
      ? rec.muscleBalanceNotes
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim())
      : [];

    const recoveryTips = Array.isArray(rec.recoveryTips)
      ? rec.recoveryTips
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim())
      : [];

    return {
      readiness,
      headline,
      volumeSummary,
      targets,
      muscleBalanceNotes,
      recoveryTips,
    };
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const mentionsDeload = /\bdeload\b/i.test(rawText);
  return {
    readiness: mentionsDeload ? 'deload' : 'progress',
    headline: lines[0]?.replace(/^#+\s*|\*\*/g, '').slice(0, 80) || 'Strength Progression Review',
    volumeSummary: lines.slice(1, 3).join(' ') || rawText.trim().slice(0, 240),
    targets: [],
    muscleBalanceNotes: lines.slice(3, 6),
    recoveryTips: [],
  };
}

export async function streamAnalyzeProgress(input: {
  readonly sessions: readonly WorkoutSessionRecord[];
  readonly unit: WeightUnit;
  readonly question?: string;
  readonly todayIso?: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<ProgressAnalysisOutcome> {
  const messages = buildProgressAnalysisMessages(input);
  const result = await runTrainerTextStream({
    feature: 'Volume & PR Progression Coach',
    messages,
    temperature: 0.4,
    maxTokens: 1400,
    signal: input.signal,
    onDelta: input.onDelta,
  });

  if (result.status !== 'completed') return result;

  return {
    status: 'completed',
    report: parseProgressAnalysisOutput(result.text),
    rawText: result.text,
  };
}
