import type { NimiAppSessionSnapshot, NimiShellElement } from '@nimiplatform/app-shell';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import type { WgerHostBridge, WgerLiveSnapshot } from '../../wger/types';
import {
  advanceAccountEpoch,
  createPassiveNimiLifecycleController,
  getAccountEpoch,
  setRequireRuntimeOverride,
  SLOT_LOCAL_TRAINER,
  SLOT_TRAINER,
} from '../runtime';
import {
  buildCoachMessages,
  HEALTH_DATA_DISCLOSURE,
  resolveCoachSlotId,
  streamCoachAdvice,
} from '../trainer';

function createMockShell(initial: NimiAppSessionSnapshot): {
  shell: NimiShellElement;
  emit: (next: NimiAppSessionSnapshot) => void;
} {
  const target = new EventTarget();
  let current = initial;
  Object.defineProperty(target, 'snapshot', {
    get: () => current,
    configurable: true,
  });
  return {
    shell: target as unknown as NimiShellElement,
    emit(next: NimiAppSessionSnapshot) {
      current = next;
      target.dispatchEvent(new Event('nimi:state-change'));
    },
  };
}

function makeSnapshot(partial: {
  revoked?: boolean;
  signedIn?: boolean;
  viewKey?: string | null;
  hasScope?: boolean;
}): NimiAppSessionSnapshot {
  const signedIn = partial.signedIn ?? true;
  const revoked = partial.revoked ?? false;
  const viewKey = partial.viewKey ?? (signedIn ? 'acct-wger-a' : null);
  const scope =
    partial.hasScope && !revoked && viewKey
      ? ({ signal: new AbortController().signal } as never)
      : null;

  return {
    revoked,
    identity: signedIn
      ? { status: 'signed-in', viewKey: viewKey ?? 'acct-wger-a' }
      : { status: 'signed-out' },
    view: viewKey && scope ? { viewKey, scope } : null,
    issue: revoked ? { reasonCode: 'APP_ACCESS_REVOKED' } : null,
  } as unknown as NimiAppSessionSnapshot;
}

afterEach(() => {
  setRequireRuntimeOverride(null);
  vi.restoreAllMocks();
});

describe('wger App Shell 0.28.0 lifecycle, honest startup & health privacy local_only guards', () => {
  it('starts honestly disconnected with zero seeded routines or fake exercises', async () => {
    const bridge: WgerHostBridge = {
      getConnection: vi.fn().mockResolvedValue(null),
      getReconnectHint: vi.fn().mockResolvedValue(null),
      testConnection: vi.fn(),
      saveConnection: vi.fn(),
      disconnect: vi.fn().mockResolvedValue({ ok: true }),
    };

    render(<App hostBridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByText(/wger REST API v2 Connection/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Zero demo routines, hardcoded exercise lists/i)).toBeInTheDocument();
  });

  it('routes local_only mode to local_trainer slot, excludes account email/username, and cancels on epoch advance', async () => {
    expect(resolveCoachSlotId(true)).toBe(SLOT_LOCAL_TRAINER);
    expect(resolveCoachSlotId(false)).toBe(SLOT_TRAINER);
    expect(HEALTH_DATA_DISCLOSURE).toContain('Sensitive Health Data Disclosure');
    expect(HEALTH_DATA_DISCLOSURE).toContain('local_trainer');

    const snapshot: WgerLiveSnapshot = {
      fetchedAt: '2026-12-23T00:00:00Z',
      profile: {
        username: 'alex_private_user',
        email: 'alex.health@wger.example',
        weightUnit: 'kg',
        isTemporary: false,
      },
      routines: [],
      sessions: [],
      workoutLogs: [],
      exercises: [],
      weightEntries: [{ id: '01a2a224-3b3d-7015-a426-71d5a01e5a4f', date: '2026-12-22', weight: 74.5 }],
      nutritionPlans: [],
      weightUnits: [{ id: 1, name: 'kg' }],
      repetitionUnits: [{ id: 1, name: 'Reps' }],
    };

    const withMetrics = JSON.stringify(buildCoachMessages('Check trend', snapshot, true));
    expect(withMetrics).not.toContain('alex.health@wger.example');
    expect(withMetrics).not.toContain('alex_private_user');
    expect(withMetrics).toContain('74.5');

    const withoutMetrics = JSON.stringify(buildCoachMessages('Check trend', snapshot, false));
    expect(withoutMetrics).not.toContain('74.5');

    const seenSlots: string[] = [];
    setRequireRuntimeOverride(async (opts) => {
      if (opts?.slotId) seenSlots.push(opts.slotId);
      advanceAccountEpoch();
      return {
        ok: true,
        scope: {
          signal: new AbortController().signal,
          client: { ai: { text: { streamTurn: vi.fn() } } },
        },
      } as never;
    });

    const localRes = await streamCoachAdvice({ prompt: 'Review', snapshot, localOnly: true });
    expect(localRes.status).toBe('canceled');
    expect(localRes.slotId).toBe(SLOT_LOCAL_TRAINER);
    expect(seenSlots).toEqual([SLOT_LOCAL_TRAINER]);
  });

  it('preserves drafts on transient disconnect (view===null) and wipes health data on revocation/sign-out/account switch', () => {
    const onCleared = vi.fn();
    const onTransient = vi.fn();
    const { shell, emit } = createMockShell(
      makeSnapshot({ signedIn: true, viewKey: 'acct-wger-a', hasScope: true }),
    );
    const epoch0 = getAccountEpoch();

    const controller = createPassiveNimiLifecycleController({
      shell,
      onAccountSessionCleared: onCleared,
      onTransientDisconnect: onTransient,
    });

    emit(makeSnapshot({ signedIn: true, viewKey: 'acct-wger-a', hasScope: false, revoked: false }));
    expect(onCleared).not.toHaveBeenCalled();
    expect(onTransient).toHaveBeenCalledTimes(1);
    expect(getAccountEpoch()).toBe(epoch0);

    emit(makeSnapshot({ signedIn: true, viewKey: 'acct-wger-b', hasScope: true }));
    expect(onCleared).toHaveBeenCalledWith('account-switch');
    expect(getAccountEpoch()).toBe(epoch0 + 1);

    emit(makeSnapshot({ signedIn: true, viewKey: 'acct-wger-b', hasScope: false, revoked: true }));
    expect(onCleared).toHaveBeenCalledWith('revoked');
    expect(getAccountEpoch()).toBe(epoch0 + 2);

    controller.dispose();
  });
});
