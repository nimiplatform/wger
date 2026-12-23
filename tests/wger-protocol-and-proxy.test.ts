// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  encodeWgerProxyBaseUrl,
  handleWgerProxyRequest,
  testWgerConnection,
  WGER_USER_CONFIRMED_HEADER,
  WgerConnectionStore,
  WgerOriginAllowlist,
  type WgerSecretCipher,
} from '../src-electron/wger-proxy';
import {
  selectDefaultRepetitionUnitId,
  selectDefaultWeightUnitId,
  WgerApiClient,
} from '../src/wger/api';
import { startMockWgerServer, type MockWgerServerHandle } from './wger-test-server';

const tempDirs: string[] = [];
const servers: MockWgerServerHandle[] = [];

const mockCipher: WgerSecretCipher = {
  isAvailable: () => true,
  encrypt: (plain) => Buffer.from(`enc:${plain}`, 'utf8').toString('base64'),
  decrypt: (cipher) => {
    const decoded = Buffer.from(cipher, 'base64').toString('utf8');
    if (!decoded.startsWith('enc:')) throw new Error('Bad cipher');
    return decoded.slice(4);
  },
};

afterEach(async () => {
  while (servers.length > 0) await servers.pop()!.close();
  while (tempDirs.length > 0) await rm(tempDirs.pop()!, { force: true, recursive: true });
});

describe('wger REST API v2 loopback protocol, safeStorage & proxy guards', () => {
  it('verifies Authorization: Token <key> against /api/v2/userprofile/ and rejects invalid keys', async () => {
    const server = await startMockWgerServer();
    servers.push(server);

    const ok = await testWgerConnection({
      serverUrl: server.baseUrl,
      apiToken: 'wger_drf_token_secret_40chars_1234567890',
    });
    expect(ok.ok).toBe(true);
    expect(ok.profile?.username).toBe('alex_lifter');
    expect(ok.profile?.weightUnit).toBe('kg');

    const bad = await testWgerConnection({
      serverUrl: server.baseUrl,
      apiToken: 'bad_token',
    });
    expect(bad.ok).toBe(false);
    expect(bad.statusCode).toBe(401);
  });

  it('encrypts wger API Token with safeStorage and purges legacy plaintext files on load', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'wger-store-'));
    tempDirs.push(dir);
    const connPath = path.join(dir, 'connection.json');
    const allowPath = path.join(dir, 'proxy-allowlist.json');

    const store = new WgerConnectionStore(connPath, new WgerOriginAllowlist(allowPath), mockCipher);
    await store.save({
      serverUrl: 'https://wger.de',
      apiToken: 'Token secret_wger_token_999',
      label: 'wger.de',
    });

    const rawDisk = await readFile(connPath, 'utf8');
    expect(rawDisk).not.toContain('secret_wger_token_999');
    expect(rawDisk).toContain('apiTokenEncrypted');

    const reloaded = new WgerConnectionStore(connPath, new WgerOriginAllowlist(allowPath), mockCipher);
    expect((await reloaded.load())?.apiToken).toBe('secret_wger_token_999');
    expect(reloaded.getAuthHeadersForOrigin('https://wger.de')).toEqual({
      authorization: 'Token secret_wger_token_999',
    });

    await writeFile(
      connPath,
      JSON.stringify({ serverUrl: 'https://wger.de', apiToken: 'plaintext_wger_secret' }),
      'utf8',
    );
    const purgeStore = new WgerConnectionStore(connPath, new WgerOriginAllowlist(allowPath), mockCipher);
    expect(await purgeStore.load()).toBeNull();
    expect(purgeStore.getReconnectHint()?.reason).toBe('legacy-plaintext-purged');
    expect(await readFile(connPath, 'utf8')).not.toContain('plaintext_wger_secret');
  });

  it('round-trips routines, sessions, set logs, exercises, weight logs & nutrition plans via proxy', async () => {
    const server = await startMockWgerServer();
    servers.push(server);

    const rendererOrigin = 'https://wger.invalid';
    const allowlist = new WgerOriginAllowlist(null, [server.baseUrl]);
    const proxyBase = encodeWgerProxyBaseUrl(server.baseUrl, rendererOrigin);

    const proxiedFetch: typeof fetch = async (input, init) => {
      const req = new Request(typeof input === 'string' ? input : input.toString(), {
        ...init,
        headers: {
          ...(init?.headers ? Object.fromEntries(new Headers(init.headers).entries()) : {}),
          origin: rendererOrigin,
        },
      });
      return handleWgerProxyRequest(req, {
        allowlist,
        activeServerUrl: server.baseUrl,
        getActiveAuthHeaders: () => ({
          authorization: 'Token wger_drf_token_secret_40chars_1234567890',
        }),
        rendererOrigin,
      });
    };

    const client = new WgerApiClient({ proxyBaseUrl: proxyBase, fetchImpl: proxiedFetch });
    const snap = await client.fetchSnapshot();
    expect(snap.routines[0]?.name).toBe('Upper / Lower Hypertrophy');
    expect(snap.exercises[0]?.name).toBe('Bench Press');
    expect(snap.sessions[0]?.id).toBe('01a2a224-6e78-79ea-a507-0571e8d0763e');
    expect(snap.workoutLogs[0]?.id).toBe('01a2a224-6d86-7124-a86d-bd60f4c35c94');
    expect(snap.workoutLogs[0]?.session).toBe('01a2a224-6e78-79ea-a507-0571e8d0763e');
    expect(snap.weightEntries[0]?.id).toBe('01a2a224-3b3d-7015-a426-71d5a01e5a4f');
    expect(snap.weightEntries[0]?.weight).toBe(74.8);
    expect(snap.nutritionPlans[0]?.goalEnergy).toBe(2650);
    expect(selectDefaultWeightUnitId(snap.weightUnits, snap.profile.weightUnit)).toBe(1);
    expect(selectDefaultRepetitionUnitId(snap.repetitionUnits)).toBe(1);

    // Log real set persisted to server
    const newSet = await client.createWorkoutLog(
      {
        date: '2026-12-23',
        exercise: 111,
        repetitions: 5,
        weight: 100,
        weightUnit: 1,
        repetitionsUnit: 1,
        routine: 101,
      },
      true,
    );
    expect(newSet.id).toMatch(/^01a2a225-/u);
    expect(newSet.weight).toBe(100);
    expect(server.workoutLogs).toHaveLength(2);

    // Log real weight entry persisted to server
    const newWeight = await client.createWeightEntry({ date: '2026-12-23', weight: 75.1 }, true);
    expect(newWeight.id).toMatch(/^01a2a225-/u);
    expect(newWeight.weight).toBe(75.1);
    expect(server.weightEntries).toHaveLength(2);

    // Unconfirmed mutation blocked
    await expect(
      client.createWeightEntry({ date: '2026-12-23', weight: 75.5 }, false),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('blocks DELETE, SSRF metadata hosts, and cross-origin redirect credential leaks', async () => {
    const server = await startMockWgerServer();
    servers.push(server);

    const rendererOrigin = 'https://wger.invalid';
    const allowlist = new WgerOriginAllowlist(null, [server.baseUrl]);
    const proxyBase = encodeWgerProxyBaseUrl(server.baseUrl, rendererOrigin);
    const opts = {
      allowlist,
      activeServerUrl: server.baseUrl,
      getActiveAuthHeaders: () => ({
        authorization: 'Token wger_drf_token_secret_40chars_1234567890',
      }),
      rendererOrigin,
    };

    const delRes = await handleWgerProxyRequest(
      new Request(`${proxyBase}/api/v2/weightentry/401/`, {
        method: 'DELETE',
        headers: { origin: rendererOrigin, [WGER_USER_CONFIRMED_HEADER]: 'true' },
      }),
      opts,
    );
    expect(delRes.status).toBe(405);

    const ssrfRes = await handleWgerProxyRequest(
      new Request(`${rendererOrigin}/_wger_proxy/http/169.254.169.254/latest/meta-data/`, {
        method: 'GET',
        headers: { origin: rendererOrigin },
      }),
      opts,
    );
    expect(ssrfRes.status).toBe(403);

    const redirectRes = await handleWgerProxyRequest(
      new Request(`${proxyBase}/api/v2/routine/redirect-trap/`, {
        method: 'GET',
        headers: { origin: rendererOrigin },
      }),
      opts,
    );
    expect(redirectRes.status).toBe(403);
  });
});
