import { describe, expect, it, vi } from 'vitest';
import type { NimiShellElement } from '@nimiplatform/app-shell';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { createStarterWgerState } from '../../wger/starterData';
import {
  attachWgerFitnessProvider,
  selectRecentWorkoutsSnapshot,
  serveWgerFitnessScope,
  WGER_FITNESS_DISPLAY_NAME,
  WGER_FITNESS_INTEGRATION_ID,
  WGER_FITNESS_OPERATIONS,
  WGER_LIST_RECENT_WORKOUTS_OP,
} from '../fitness-provider';

const FIXED_TODAY = '2026-05-15';

describe('wger cross-app fitness.v1 integration provider', () => {
  it('declares strict retryPolicy: none, supportsCancel: false, and effect: read', () => {
    expect(WGER_FITNESS_INTEGRATION_ID).toBe('io.github.nimiplatform.wger.fitness.v1');
    expect(WGER_FITNESS_DISPLAY_NAME).toBe('wger · Strength & Workout Log');
    expect(WGER_FITNESS_OPERATIONS).toHaveLength(1);

    const op = WGER_FITNESS_OPERATIONS[0]!;
    expect(op.name).toBe(WGER_LIST_RECENT_WORKOUTS_OP);
    expect(op.effect).toBe('read');
    expect(op.retryPolicy).toBe('none');
    expect(op.supportsCancel).toBe(false);
    expect(() => JSON.parse(op.inputSchemaJson)).not.toThrow();
    expect(() => JSON.parse(op.outputSchemaJson)).not.toThrow();
  });

  it('selects recent workouts with volume, duration, estimated calories, and filters', () => {
    const state = createStarterWgerState(FIXED_TODAY);
    const snapshot = selectRecentWorkoutsSnapshot(
      state,
      { withinDays: 14, limit: 5 },
      FIXED_TODAY,
    );

    expect(snapshot.asOfDate).toBe(FIXED_TODAY);
    expect(snapshot.withinDays).toBe(14);
    expect(snapshot.workouts.length).toBe(5);
    expect(snapshot.totalWorkoutsReturned).toBe(5);
    expect(snapshot.summary.totalVolumeKg).toBeGreaterThan(0);
    expect(snapshot.summary.totalVolumeLb).toBeGreaterThan(snapshot.summary.totalVolumeKg);
    expect(snapshot.summary.totalDurationMinutes).toBeGreaterThan(150);
    expect(snapshot.summary.totalEstimatedCaloriesBurned).toBeGreaterThan(1000);

    const first = snapshot.workouts[0]!;
    expect(first.durationMinutes).toBeGreaterThan(0);
    expect(first.totalVolumeKg).toBeGreaterThan(0);
    expect(first.estimatedCaloriesBurned).toBeGreaterThan(0);
    expect(first.muscleGroups.length).toBeGreaterThan(0);
  });

  it('registers provider, serves fitness.list_recent_workouts, rejects bad ops, and unregisters cleanly', async () => {
    const controller = new AbortController();
    const state = createStarterWgerState(FIXED_TODAY);
    let polls = 0;

    const provider: NimiAppIntegrationProvider = {
      registerProvider: vi.fn(async (input) => {
        expect(input.integrationId).toBe(WGER_FITNESS_INTEGRATION_ID);
        expect(input.displayName).toBe(WGER_FITNESS_DISPLAY_NAME);
        return {
          targetRef: 'iap_wger_fitness_1',
          integrationId: input.integrationId,
          displayName: input.displayName,
          kind: 'app',
          accountLabel: '',
          available: true,
          operations: [...input.operations],
          permittedOperations: [],
          skill: input.skill,
        };
      }),
      pollProvider: vi.fn(async () => {
        polls += 1;
        if (polls === 1) {
          return {
            calls: [
              {
                callId: 'call-workouts-1',
                targetRef: 'iap_wger_fitness_1',
                operation: WGER_LIST_RECENT_WORKOUTS_OP,
                inputJson: JSON.stringify({ withinDays: 10, limit: 4 }),
                consumerDisplayName: 'OpenNutriTracker',
                consumerRef: 'consumer-ont',
                inputAssets: [],
                files: undefined,
              },
              {
                callId: 'call-unknown-1',
                targetRef: 'iap_wger_fitness_1',
                operation: 'fitness.delete_all',
                inputJson: '{}',
                consumerDisplayName: 'OpenNutriTracker',
                consumerRef: 'consumer-ont',
                inputAssets: [],
                files: undefined,
              },
              {
                callId: 'call-bad-json-1',
                targetRef: 'iap_wger_fitness_1',
                operation: WGER_LIST_RECENT_WORKOUTS_OP,
                inputJson: '{invalid-json',
                consumerDisplayName: 'OpenNutriTracker',
                consumerRef: 'consumer-ont',
                inputAssets: [],
                files: undefined,
              },
            ],
            canceledCallIds: [],
          };
        }
        controller.abort();
        return { calls: [], canceledCallIds: [] };
      }),
      completeProvider: vi.fn(async () => ({}) as never),
      unregisterProvider: vi.fn(async () => ({}) as never),
    };

    await serveWgerFitnessScope(provider, () => state, controller.signal, {
      todayIso: () => FIXED_TODAY,
    });

    expect(provider.registerProvider).toHaveBeenCalledTimes(1);
    expect(provider.completeProvider).toHaveBeenCalledTimes(3);

    const okCall = vi.mocked(provider.completeProvider).mock.calls[0]?.[0];
    expect(okCall?.errorCode).toBe('');
    const parsed = JSON.parse(okCall?.resultJson ?? '{}') as {
      workouts: Array<{ totalVolumeKg: number; durationMinutes: number; estimatedCaloriesBurned: number }>;
      summary: { totalEstimatedCaloriesBurned: number };
    };
    expect(parsed.workouts.length).toBeGreaterThan(0);
    expect(parsed.workouts.length).toBeLessThanOrEqual(4);
    expect(parsed.workouts[0]!.estimatedCaloriesBurned).toBeGreaterThan(0);
    expect(parsed.summary.totalEstimatedCaloriesBurned).toBeGreaterThan(0);

    const unsupportedCall = vi.mocked(provider.completeProvider).mock.calls[1]?.[0];
    expect(unsupportedCall?.errorCode).toBe('WGER_UNSUPPORTED_OPERATION');

    const badJsonCall = vi.mocked(provider.completeProvider).mock.calls[2]?.[0];
    expect(badJsonCall?.errorCode).toBe('WGER_INVALID_INPUT');

    expect(provider.unregisterProvider).toHaveBeenCalledWith({
      targetRef: 'iap_wger_fitness_1',
    });
  });

  it('passively registers on nimi:scope-change and unregisters on transient disconnect without clearing workouts or opening Nimi Center', async () => {
    const fakeShell = new EventTarget() as unknown as NimiShellElement & {
      scope: unknown;
      openCenter: ReturnType<typeof vi.fn>;
    };
    fakeShell.scope = null;
    fakeShell.openCenter = vi.fn();

    const state = createStarterWgerState(FIXED_TODAY);
    const registerProvider = vi.fn(async (input) => ({
      targetRef: 'iap_live_wger',
      integrationId: input.integrationId,
      displayName: input.displayName,
      kind: 'app' as const,
      accountLabel: '',
      available: true,
      operations: [...input.operations],
      permittedOperations: [],
      skill: input.skill,
    }));
    const unregisterProvider = vi.fn(async () => ({}));
    const pollResolvers: Array<(val: { calls: []; canceledCallIds: [] }) => void> = [];
    const pollProvider = vi.fn(
      () =>
        new Promise<{ calls: []; canceledCallIds: [] }>((resolve) => {
          pollResolvers.push(resolve);
        }),
    );

    const detach = attachWgerFitnessProvider({
      shell: fakeShell,
      readState: () => state,
    });

    const scopeController = new AbortController();
    fakeShell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: {
          scope: {
            signal: scopeController.signal,
            client: {
              integration: {
                registerProvider,
                pollProvider,
                completeProvider: vi.fn(async () => ({})),
                unregisterProvider,
              },
            },
          },
          retained: false,
          reason: 'connected',
        },
      }),
    );

    await vi.waitFor(() => expect(registerProvider).toHaveBeenCalledTimes(1));
    expect(fakeShell.openCenter).not.toHaveBeenCalled();

    // Transient disconnect -> unregisters provider, keeps local workouts intact, never opens Nimi Center
    fakeShell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );
    pollResolvers.forEach((fn) => fn({ calls: [], canceledCallIds: [] }));

    await vi.waitFor(() =>
      expect(unregisterProvider).toHaveBeenCalledWith({ targetRef: 'iap_live_wger' }),
    );
    expect(state.sessions.length).toBeGreaterThan(0);
    expect(fakeShell.openCenter).not.toHaveBeenCalled();

    detach();
  });
});
