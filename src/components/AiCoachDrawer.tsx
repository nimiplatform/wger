import { Lock, Send, ShieldAlert, Sparkles, Square, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  COACH_QUICK_PROMPTS,
  HEALTH_DATA_DISCLOSURE,
  resolveCoachSlotId,
  streamCoachAdvice,
} from '../nimi/trainer';
import type { WgerLiveSnapshot } from '../wger/types';

interface AiCoachDrawerProps {
  readonly open: boolean;
  readonly snapshot: WgerLiveSnapshot | null;
  readonly sessionRevision: number;
  readonly onClose: () => void;
}

export function AiCoachDrawer({
  open,
  snapshot,
  sessionRevision,
  onClose,
}: AiCoachDrawerProps) {
  const [localOnly, setLocalOnly] = useState(true);
  const [includeHealthMetrics, setIncludeHealthMetrics] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [responseText, setResponseText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setResponseText('');
    setStatusMessage(null);
  }, [sessionRevision]);

  useEffect(() => () => abortRef.current?.abort(), []);

  if (!open) return null;

  const activeSlotId = resolveCoachSlotId(localOnly);

  const runPrompt = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || streaming) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    setStatusMessage(null);
    setResponseText('');

    const result = await streamCoachAdvice({
      prompt: trimmed,
      snapshot,
      localOnly,
      includeHealthMetrics,
      signal: controller.signal,
      onDelta: (_chunk, fullText) => setResponseText(fullText),
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
      setStreaming(false);
    }

    if (result.status === 'connection-required') {
      setStatusMessage(
        localOnly
          ? 'Connect Nimi PC with an on-device local text model to run Local-Only AI Coach.'
          : 'Connect Nimi PC in the top shell bar to run the AI Workout & Nutrition Coach.',
      );
    } else if (result.status === 'failed') {
      setStatusMessage(result.message);
    } else if (result.status === 'canceled') {
      setStatusMessage('AI request canceled.');
    }
  };

  return (
    <aside
      aria-label="AI Workout & Nutrition Coach"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l shadow-xl"
      style={{
        backgroundColor: 'var(--wger-surface)',
        borderColor: 'var(--wger-border)',
      }}
    >
      <div
        className="flex items-center justify-between border-b px-4 py-3"
        style={{ borderColor: 'var(--wger-border)' }}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" style={{ color: 'var(--wger-accent)' }} />
          <span className="text-sm font-semibold">AI Workout &amp; Nutrition Coach</span>
        </div>
        <div className="flex items-center gap-2">
          <nimi-model-pill slot-id={activeSlotId}></nimi-model-pill>
          <button type="button" onClick={onClose} aria-label="Close AI Coach" className="p-1">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        className="border-b px-4 py-3 text-xs"
        style={{
          backgroundColor: 'var(--wger-gold-soft)',
          borderColor: 'var(--wger-border)',
        }}
      >
        <div className="flex items-start gap-2">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--wger-gold)' }} />
          <p>{HEALTH_DATA_DISCLOSURE}</p>
        </div>
        <div className="mt-2.5 flex flex-col gap-1.5">
          <label className="flex items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={localOnly}
              onChange={(e) => setLocalOnly(e.target.checked)}
            />
            <Lock className="h-3.5 w-3.5" />
            Local-Only Mode (<code>local_trainer</code>, on-device only)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeHealthMetrics}
              onChange={(e) => setIncludeHealthMetrics(e.target.checked)}
            />
            Include body weight logs &amp; nutrition plan macros in prompt context
          </label>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="mb-4 flex flex-wrap gap-2">
          {COACH_QUICK_PROMPTS.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={streaming}
              onClick={() => {
                setPrompt(item.prompt);
                void runPrompt(item.prompt);
              }}
              className="rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium disabled:opacity-50"
              style={{
                backgroundColor: 'var(--wger-surface-muted)',
                borderColor: 'var(--wger-border)',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {statusMessage ? (
          <div
            className="mb-3 rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--wger-gold-soft)',
              borderColor: 'var(--wger-gold)',
            }}
          >
            {statusMessage}
          </div>
        ) : null}

        {responseText ? (
          <div
            className="whitespace-pre-wrap rounded-xl border p-3.5 text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--wger-surface-muted)',
              borderColor: 'var(--wger-border)',
            }}
          >
            {responseText}
          </div>
        ) : (
          <p className="text-xs" style={{ color: 'var(--wger-muted)' }}>
            Ask for progression feedback, workout planning, or nutrition macro alignment.
          </p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runPrompt(prompt);
        }}
        className="border-t p-3"
        style={{ borderColor: 'var(--wger-border)' }}
      >
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask your workout or nutrition coach..."
            className="flex-1 resize-none rounded-lg border bg-transparent px-3 py-2 text-xs outline-none"
            style={{ borderColor: 'var(--wger-border)' }}
          />
          {streaming ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--wger-danger)' }}
            >
              <Square className="h-3.5 w-3.5" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!prompt.trim()}
              className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--wger-primary)' }}
            >
              <Send className="h-3.5 w-3.5" />
              Ask
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
