import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import type { WgerLiveSnapshot } from '../wger/types';
import {
  getAccountEpoch,
  getRequireRuntimeFn,
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  SLOT_LOCAL_TRAINER,
  SLOT_TRAINER,
  WGER_AI_MAX_TOKENS,
  type RequireRuntimeFn,
} from './runtime';

export const HEALTH_DATA_DISCLOSURE =
  'Sensitive Health Data Disclosure: Workout logs, body weight measurements, and nutrition targets are personal health data. Local-Only Mode (default ON) routes strictly through the on-device `local_trainer` slot so health data never leaves your PC. Disabling Local-Only Mode allows cloud-routed models via Nimi PC. Advisory only — not medical or clinical nutrition advice.';

export const COACH_QUICK_PROMPTS = [
  {
    id: 'progression-review',
    label: 'Analyze volume & progression',
    prompt:
      'Review my recent wger workout logs and routines, summarize volume balance, and recommend safe progressive overload or deload adjustments.',
  },
  {
    id: 'nutrition-alignment',
    label: 'Align nutrition & weight trend',
    prompt:
      'Compare my live wger nutrition plan macro targets against my recent body weight log trend and suggest practical adjustments (non-medical).',
  },
  {
    id: 'next-session',
    label: 'Plan next training session',
    prompt:
      'Propose a focused next workout session using exercises from my wger exercise catalog without modifying my server logs.',
  },
] as const;

export type CoachStreamResult =
  | { readonly status: 'completed'; readonly text: string; readonly slotId: string }
  | { readonly status: 'canceled'; readonly text: string; readonly slotId: string }
  | { readonly status: 'connection-required'; readonly slotId: string }
  | { readonly status: 'failed'; readonly message: string; readonly text: string; readonly slotId: string };

export interface StreamCoachAdviceOptions {
  readonly prompt: string;
  readonly snapshot: WgerLiveSnapshot | null;
  readonly localOnly: boolean;
  readonly includeHealthMetrics?: boolean;
  readonly signal?: AbortSignal;
  readonly onDelta?: (chunk: string, fullText: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}

export function resolveCoachSlotId(localOnly: boolean): typeof SLOT_LOCAL_TRAINER | typeof SLOT_TRAINER {
  return localOnly ? SLOT_LOCAL_TRAINER : SLOT_TRAINER;
}

export function buildCoachMessages(
  prompt: string,
  snapshot: WgerLiveSnapshot | null,
  includeHealthMetrics = true,
): readonly NimiLocalAppTextMessage[] {
  const exerciseNameById = new Map((snapshot?.exercises ?? []).map((e) => [e.id, e.name]));

  // Intentionally omits account email, username, and API token.
  const context = snapshot
    ? {
        connected: true,
        fetchedAt: snapshot.fetchedAt,
        weightUnit: snapshot.profile.weightUnit,
        routines: snapshot.routines.slice(0, 10).map((r) => ({
          name: r.name,
          start: r.start,
          end: r.end,
        })),
        recentLogs: snapshot.workoutLogs.slice(0, 25).map((l) => ({
          date: l.date,
          exercise: exerciseNameById.get(l.exercise) ?? `Exercise #${l.exercise}`,
          reps: l.repetitions,
          weight: l.weight,
          rir: l.rir,
        })),
        weightEntries: includeHealthMetrics
          ? snapshot.weightEntries.slice(0, 15).map((w) => ({ date: w.date, weight: w.weight }))
          : [],
        nutritionPlans: includeHealthMetrics
          ? snapshot.nutritionPlans.slice(0, 5).map((n) => ({
              description: n.description,
              goalEnergy: n.goalEnergy,
              goalProtein: n.goalProtein,
              goalCarbs: n.goalCarbohydrates,
              goalFat: n.goalFat,
            }))
          : [],
      }
    : {
        connected: false,
        note: 'No live wger server is connected. Do not fabricate workouts or weight measurements.',
      };

  return [
    {
      role: 'system',
      text: [
        'You are the wger AI Workout & Nutrition Coach for a real wger REST API v2 companion.',
        'STRICT BOUNDARY: You provide general educational fitness & nutrition guidance only — never medical diagnosis or clinical prescriptions. Never claim you saved or modified wger logs.',
        'Ground all observations strictly in the live wger JSON below (credentials, usernames, and emails are intentionally excluded).',
      ].join('\n'),
    },
    {
      role: 'user',
      text: [
        `Request: ${prompt.trim() || 'Review my recent wger workouts and body weight trend.'}`,
        '',
        'Live wger API v2 Context:',
        JSON.stringify(context, null, 2),
      ].join('\n'),
    },
  ];
}

export async function streamCoachAdvice(
  options: StreamCoachAdviceOptions,
): Promise<CoachStreamResult> {
  const slotId = resolveCoachSlotId(options.localOnly);
  const startEpoch = getAccountEpoch();
  const requireFn = getRequireRuntimeFn(options.requireRuntimeFn);
  const runtime = await requireFn({
    feature: options.localOnly
      ? 'On-Device AI Workout & Nutrition Coach'
      : 'AI Workout & Nutrition Coach',
    action: 'ai',
    slotId,
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (startEpoch !== getAccountEpoch()) return { status: 'canceled', text: '', slotId };
  if (isNimiConnectionRequiredResult(runtime) || !runtime.ok) {
    return { status: 'connection-required', slotId };
  }

  const { scope } = runtime;
  if (options.signal?.aborted || scope.signal.aborted) {
    return { status: 'canceled', text: '', slotId };
  }

  const turnInput: NimiLocalAppTextTurnInput = {
    selection: { slotId },
    messages: buildCoachMessages(
      options.prompt,
      options.snapshot,
      options.includeHealthMetrics ?? true,
    ),
    maxTokens: WGER_AI_MAX_TOKENS,
    temperature: 0.35,
  };

  let fullText = '';
  let aborted = false;
  let cancelStreamFn: (() => Promise<void>) | null = null;

  const cancelStream = () => {
    if (aborted) return;
    aborted = true;
    void cancelStreamFn?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(cancelStream);
  options.signal?.addEventListener('abort', cancelStream, { once: true });
  scope.signal.addEventListener('abort', cancelStream, { once: true });

  try {
    const stream = await scope.client.ai.text.streamTurn(turnInput);
    cancelStreamFn = () => Promise.resolve(stream.cancel());

    if (
      aborted ||
      startEpoch !== getAccountEpoch() ||
      options.signal?.aborted ||
      scope.signal.aborted
    ) {
      await Promise.resolve(stream.cancel()).catch(() => undefined);
      return { status: 'canceled', text: fullText, slotId };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (
        aborted ||
        startEpoch !== getAccountEpoch() ||
        options.signal?.aborted ||
        scope.signal.aborted
      ) {
        await Promise.resolve(stream.cancel()).catch(() => undefined);
        return { status: 'canceled', text: fullText, slotId };
      }
      if (event.type === 'delta' && event.text) {
        fullText += event.text;
        options.onDelta?.(event.text, fullText);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI Workout Coach failed'}${hint}`,
          text: fullText,
          slotId,
        };
      } else if (event.type === 'completed') {
        return startEpoch !== getAccountEpoch()
          ? { status: 'canceled', text: '', slotId }
          : { status: 'completed', text: fullText, slotId };
      }
    }
    return aborted || startEpoch !== getAccountEpoch()
      ? { status: 'canceled', text: '', slotId }
      : { status: 'completed', text: fullText, slotId };
  } catch (error) {
    if (
      aborted ||
      startEpoch !== getAccountEpoch() ||
      options.signal?.aborted ||
      scope.signal.aborted
    ) {
      return { status: 'canceled', text: fullText, slotId };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      text: fullText,
      slotId,
    };
  } finally {
    unregister();
    options.signal?.removeEventListener('abort', cancelStream);
    scope.signal.removeEventListener('abort', cancelStream);
  }
}
