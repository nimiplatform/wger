import { useCallback, useEffect, useRef, useState } from 'react';
import { AiCoachDrawer } from './components/AiCoachDrawer';
import { ConnectWgerView } from './components/ConnectWgerView';
import { WgerDashboard } from './components/WgerDashboard';
import {
  abortAllActiveNimiOperations,
  createPassiveNimiLifecycleController,
  getAccountEpoch,
} from './nimi/runtime';
import { WgerApiClient } from './wger/api';
import type {
  WgerConnectionInfo,
  WgerHostBridge,
  WgerLiveSnapshot,
  WgerReconnectHint,
} from './wger/types';

export interface AppProps {
  readonly hostBridge?: WgerHostBridge | null;
}

export function App({ hostBridge }: AppProps = {}) {
  const bridge = hostBridge !== undefined ? hostBridge : (window.wgerNimiHost ?? null);

  const [booting, setBooting] = useState(true);
  const [connection, setConnection] = useState<WgerConnectionInfo | null>(null);
  const [reconnectHint, setReconnectHint] = useState<WgerReconnectHint | null>(null);
  const [snapshot, setSnapshot] = useState<WgerLiveSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [transientNotice, setTransientNotice] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [sessionRevision, setSessionRevision] = useState(0);
  const [weightDraft, setWeightDraft] = useState('');

  const fetchAbortRef = useRef<AbortController | null>(null);

  const loadSnapshot = useCallback(async (conn: WgerConnectionInfo) => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;
    const startEpoch = getAccountEpoch();
    setLoading(true);
    setError(null);
    try {
      const client = new WgerApiClient({ proxyBaseUrl: conn.proxyBaseUrl });
      const next = await client.fetchSnapshot(controller.signal);
      if (controller.signal.aborted || startEpoch !== getAccountEpoch()) return;
      setSnapshot(next);
    } catch (err) {
      if (controller.signal.aborted || startEpoch !== getAccountEpoch()) return;
      setError(err instanceof Error ? err.message : 'Unable to fetch wger data.');
    } finally {
      if (fetchAbortRef.current === controller) {
        fetchAbortRef.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      if (!bridge) {
        if (active) setBooting(false);
        return;
      }
      try {
        const [conn, hint] = await Promise.all([
          bridge.getConnection(),
          bridge.getReconnectHint(),
        ]);
        if (!active) return;
        setConnection(conn);
        setReconnectHint(hint);
        if (conn) void loadSnapshot(conn);
      } finally {
        if (active) setBooting(false);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [bridge, loadSnapshot]);

  useEffect(() => {
    const lifecycle = createPassiveNimiLifecycleController({
      onAbortInFlightWork: () => {
        fetchAbortRef.current?.abort();
      },
      onTransientDisconnect: () => {
        setTransientNotice(
          'Nimi PC temporarily disconnected — your active wger session and weight draft are preserved.',
        );
      },
      onAccountSessionCleared: (reason) => {
        // Fail-closed health data & credential cleanup on revocation, sign-out, or account switch.
        fetchAbortRef.current?.abort();
        abortAllActiveNimiOperations();
        setAiOpen(false);
        setConnection(null);
        setSnapshot(null);
        setWeightDraft('');
        setTransientNotice(null);
        setSessionRevision((n) => n + 1);
        setSessionNotice(
          reason === 'revoked'
            ? 'Nimi access was revoked. wger credentials and in-memory health data were cleared.'
            : reason === 'account-switch'
              ? 'Nimi account switched. Previous wger credentials and health logs were cleared.'
              : 'Signed out of Nimi. wger credentials and in-memory health data were cleared.',
        );
        void bridge?.disconnect().catch(() => undefined);
      },
      onViewKeyChange: (viewKey) => {
        if (viewKey) setTransientNotice(null);
      },
    });
    return () => lifecycle.dispose();
  }, [bridge]);

  const handleConnected = (next: WgerConnectionInfo) => {
    setSessionNotice(null);
    setTransientNotice(null);
    setReconnectHint(null);
    setConnection(next);
    void loadSnapshot(next);
  };

  const handleDisconnect = async () => {
    fetchAbortRef.current?.abort();
    abortAllActiveNimiOperations();
    setAiOpen(false);
    await bridge?.disconnect().catch(() => undefined);
    setConnection(null);
    setSnapshot(null);
    setWeightDraft('');
    setSessionRevision((n) => n + 1);
  };

  if (booting) {
    return (
      <div className="flex h-full items-center justify-center text-sm">
        Initializing wger Companion...
      </div>
    );
  }

  if (!connection) {
    return (
      <ConnectWgerView
        hostBridge={bridge}
        reconnectHint={reconnectHint}
        sessionNotice={sessionNotice}
        onConnected={handleConnected}
      />
    );
  }

  return (
    <>
      <WgerDashboard
        connection={connection}
        snapshot={snapshot}
        loading={loading}
        error={error}
        transientNotice={transientNotice}
        weightDraft={weightDraft}
        onWeightDraftChange={setWeightDraft}
        onRefresh={() => loadSnapshot(connection)}
        onOpenAi={() => setAiOpen(true)}
        onDisconnect={handleDisconnect}
      />
      <AiCoachDrawer
        open={aiOpen}
        snapshot={snapshot}
        sessionRevision={sessionRevision}
        onClose={() => setAiOpen(false)}
      />
    </>
  );
}

export default App;
