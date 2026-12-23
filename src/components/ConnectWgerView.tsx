import { AlertTriangle, CheckCircle2, Dumbbell, KeyRound, Lock, Server, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type {
  WgerConnectionInfo,
  WgerConnectionTestResult,
  WgerHostBridge,
  WgerReconnectHint,
} from '../wger/types';

interface ConnectWgerViewProps {
  readonly hostBridge: WgerHostBridge | null;
  readonly reconnectHint: WgerReconnectHint | null;
  readonly sessionNotice: string | null;
  readonly onConnected: (connection: WgerConnectionInfo) => void;
}

export function ConnectWgerView({
  hostBridge,
  reconnectHint,
  sessionNotice,
  onConnected,
}: ConnectWgerViewProps) {
  const [serverUrl, setServerUrl] = useState(reconnectHint?.serverUrl ?? 'https://wger.de');
  const [apiToken, setApiToken] = useState('');
  const [label, setLabel] = useState(reconnectHint?.label ?? '');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<WgerConnectionTestResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleTest = async () => {
    if (!hostBridge) {
      setErrorMessage('Native Electron host bridge is unavailable.');
      return;
    }
    setErrorMessage(null);
    setTestResult(null);
    setTesting(true);
    try {
      const result = await hostBridge.testConnection({ serverUrl, apiToken });
      setTestResult(result);
      if (!result.ok) setErrorMessage(result.error ?? 'Unable to verify wger connection.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Connection test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleConnect = async (event: FormEvent) => {
    event.preventDefault();
    if (!hostBridge) {
      setErrorMessage('Native Electron host bridge is unavailable.');
      return;
    }
    setErrorMessage(null);
    setSaving(true);
    try {
      const verified = await hostBridge.testConnection({ serverUrl, apiToken });
      setTestResult(verified);
      if (!verified.ok) {
        setErrorMessage(verified.error ?? 'Connection verification failed.');
        return;
      }
      const saved = await hostBridge.saveConnection({
        serverUrl: verified.serverUrl ?? serverUrl,
        apiToken,
        label: label.trim() || verified.profile?.username || undefined,
      });
      setApiToken('');
      onConnected(saved);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save connection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="min-h-full px-6 py-10"
      style={{ backgroundColor: 'var(--wger-canvas)', color: 'var(--wger-text)' }}
    >
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: 'var(--wger-primary)' }}
          >
            <Dumbbell className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">wger Companion</h1>
            <p className="text-sm" style={{ color: 'var(--wger-muted)' }}>
              Connect directly to wger.de or your self-hosted wger Workout Manager REST API v2.
            </p>
          </div>
        </div>

        {sessionNotice ? (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs"
            style={{
              backgroundColor: 'var(--wger-gold-soft)',
              borderColor: 'var(--wger-gold)',
            }}
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--wger-gold)' }} />
            <span>{sessionNotice}</span>
          </div>
        ) : null}

        {reconnectHint ? (
          <div
            className="mb-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs"
            style={{
              backgroundColor: 'var(--wger-accent-soft)',
              borderColor: 'var(--wger-accent)',
            }}
          >
            <Lock className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--wger-accent)' }} />
            <div>
              <p className="font-medium">Re-enter your wger API Token to reconnect</p>
              <p className="mt-0.5" style={{ color: 'var(--wger-muted)' }}>
                {reconnectHint.reason === 'legacy-plaintext-purged'
                  ? 'A legacy plaintext token was removed. Re-enter your API Token to store it encrypted with OS safeStorage.'
                  : reconnectHint.reason === 'encryption-unavailable'
                    ? 'OS credential decryption is currently unavailable. Re-enter your token for a session-only connection.'
                    : 'Your previous connection used session-only memory.'}
              </p>
            </div>
          </div>
        ) : null}

        <form
          onSubmit={(e) => void handleConnect(e)}
          className="rounded-2xl border p-6 shadow-sm"
          style={{
            backgroundColor: 'var(--wger-surface)',
            borderColor: 'var(--wger-border)',
          }}
        >
          <div
            className="mb-5 flex items-center justify-between border-b pb-4"
            style={{ borderColor: 'var(--wger-border)' }}
          >
            <h2 className="text-base font-semibold">wger REST API v2 Connection</h2>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
              style={{
                backgroundColor: 'var(--wger-surface-muted)',
                color: 'var(--wger-muted)',
              }}
            >
              <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--wger-success)' }} />
              Electron safeStorage
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="wger-server-url" className="mb-1.5 block text-xs font-medium">
                wger Server URL
              </label>
              <div className="relative">
                <Server
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4"
                  style={{ color: 'var(--wger-muted)' }}
                />
                <input
                  id="wger-server-url"
                  type="url"
                  required
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="https://wger.de or https://wger.home.arpa"
                  className="w-full rounded-lg border bg-transparent py-2 pr-3 pl-9 text-sm outline-none"
                  style={{ borderColor: 'var(--wger-border)' }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="wger-api-token" className="mb-1.5 block text-xs font-medium">
                API Key (<code>Authorization: Token &lt;key&gt;</code>)
              </label>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4"
                  style={{ color: 'var(--wger-muted)' }}
                />
                <input
                  id="wger-api-token"
                  type="password"
                  required
                  autoComplete="off"
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder="40-character DRF API token"
                  className="w-full rounded-lg border bg-transparent py-2 pr-3 pl-9 text-sm outline-none"
                  style={{ borderColor: 'var(--wger-border)' }}
                />
              </div>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--wger-muted)' }}>
                Copy from wger under User Profile → API Key. Encrypted via OS safeStorage; workout
                and body weight health data is never persisted in localStorage.
              </p>
            </div>

            <div>
              <label htmlFor="wger-label" className="mb-1.5 block text-xs font-medium">
                Server Label (optional)
              </label>
              <input
                id="wger-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="wger.de"
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
                style={{ borderColor: 'var(--wger-border)' }}
              />
            </div>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="mt-4 rounded-lg border px-3.5 py-2.5 text-xs"
              style={{
                backgroundColor: 'var(--wger-danger-soft)',
                borderColor: 'var(--wger-danger)',
                color: 'var(--wger-danger)',
              }}
            >
              {errorMessage}
            </div>
          ) : null}

          {testResult?.ok && testResult.profile ? (
            <div
              className="mt-4 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs"
              style={{
                backgroundColor: 'var(--wger-success-soft)',
                borderColor: 'var(--wger-success)',
                color: 'var(--wger-success)',
              }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Verified as <strong>{testResult.profile.username}</strong> ({testResult.profile.weightUnit}) at{' '}
                <strong>{testResult.serverOrigin}</strong>.
              </span>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing || saving || !apiToken.trim()}
              className="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
              style={{ borderColor: 'var(--wger-border)' }}
            >
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              type="submit"
              disabled={testing || saving || !apiToken.trim()}
              className="rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--wger-primary)' }}
            >
              {saving ? 'Connecting...' : 'Verify & Connect'}
            </button>
          </div>
        </form>

        <div
          className="mt-6 rounded-xl border p-4 text-xs"
          style={{
            backgroundColor: 'var(--wger-surface-muted)',
            borderColor: 'var(--wger-border)',
            color: 'var(--wger-muted)',
          }}
        >
          <p className="font-semibold" style={{ color: 'var(--wger-text)' }}>
            Honest Disconnected Companion &amp; Health Privacy
          </p>
          <p className="mt-1">
            Zero demo routines, hardcoded exercise lists, or fake weight entries are seeded locally.
            The AI Workout &amp; Nutrition Coach defaults to strictly on-device{' '}
            <code>local_only</code> inference to keep sensitive health data private.
          </p>
        </div>
      </div>
    </div>
  );
}
