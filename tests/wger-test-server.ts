import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface MockWgerServerHandle {
  readonly baseUrl: string;
  readonly port: number;
  readonly workoutLogs: Array<Record<string, unknown>>;
  readonly weightEntries: Array<Record<string, unknown>>;
  readonly close: () => Promise<void>;
}

export async function startMockWgerServer(options: {
  readonly validToken?: string;
  readonly redirectTargetUrl?: string;
} = {}): Promise<MockWgerServerHandle> {
  const validToken = options.validToken ?? 'wger_drf_token_secret_40chars_1234567890';

  const routines = [
    {
      id: 101,
      name: 'Upper / Lower Hypertrophy',
      description: '4-day strength split',
      created: '2026-12-01T10:00:00Z',
      start: '2026-12-01',
      end: '2027-02-28',
      fit_in_week: true,
      is_template: false,
      is_public: false,
    },
  ];
  const sessions = [
    {
      id: '01a2a224-6e78-79ea-a507-0571e8d0763e',
      routine: 101,
      day: 1,
      notes: 'Felt strong on bench press',
      impression: '3',
      datetime_start: '2026-12-20T09:00:00Z',
      datetime_end: '2026-12-20T10:00:00Z',
    },
  ];
  const workoutLogs: Array<Record<string, unknown>> = [
    {
      id: '01a2a224-6d86-7124-a86d-bd60f4c35c94',
      date: '2026-12-20T09:20:00Z',
      session: '01a2a224-6e78-79ea-a507-0571e8d0763e',
      routine: 101,
      exercise: 73,
      repetitions: '8.00',
      repetitions_unit: 1,
      weight: '80.00',
      weight_unit: 1,
      rir: '2',
      notes: 'Clean lockout',
    },
  ];
  const exercises = [
    {
      id: 73,
      category: { id: 11, name: 'Chest' },
      muscles: [{ id: 4, name: 'Pectoralis major', name_en: 'Chest' }],
      equipment: [{ id: 1, name: 'Barbell' }],
      translations: [
        { language: 2, name: 'Bench Press', description: '<p>Flat barbell bench press.</p>' },
      ],
    },
    {
      id: 111,
      category: { id: 9, name: 'Legs' },
      muscles: [{ id: 10, name: 'Quadriceps femoris', name_en: 'Quads' }],
      equipment: [{ id: 1, name: 'Barbell' }],
      translations: [{ language: 2, name: 'Barbell Squat', description: '<p>Back squat.</p>' }],
    },
  ];
  const weightEntries: Array<Record<string, unknown>> = [
    { id: '01a2a224-3b3d-7015-a426-71d5a01e5a4f', date: '2026-12-20T07:30:00Z', weight: '74.80' },
  ];
  const nutritionPlans = [
    {
      id: 501,
      creation_date: '2026-12-01',
      description: 'Lean Bulk Plan',
      goal_energy: 2650,
      goal_protein: 165,
      goal_carbohydrates: 310,
      goal_fat: 75,
      goal_fiber: 35,
    },
  ];

  const readJsonBody = async (req: IncomingMessage): Promise<Record<string, unknown>> => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  };

  const sendJson = (res: ServerResponse, statusCode: number, body: unknown) => {
    res.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };

  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');

      if (url.pathname === '/api/v2/routine/redirect-trap/') {
        res.writeHead(302, {
          location: options.redirectTargetUrl ?? 'https://evil.example.org/api/v2/userprofile/',
        });
        res.end();
        return;
      }

      if (req.headers.authorization !== `Token ${validToken}`) {
        sendJson(res, 401, { detail: 'Invalid token.' });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/v2/userprofile/') {
        sendJson(res, 200, {
          username: 'alex_lifter',
          email: 'alex.private@wger.example',
          weight_unit: 'kg',
          is_temporary: false,
        });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/v2/routine/') {
        sendJson(res, 200, { count: routines.length, results: routines });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/v2/workoutsession/') {
        sendJson(res, 200, { count: sessions.length, results: sessions });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/v2/workoutlog/') {
        sendJson(res, 200, { count: workoutLogs.length, results: workoutLogs });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/v2/workoutlog/') {
        const body = await readJsonBody(req);
        const created = {
          id: `01a2a225-0000-7000-8000-00000000030${workoutLogs.length + 1}`,
          date: body.date ?? '2026-12-23',
          session: body.session ?? '01a2a224-6e78-79ea-a507-0571e8d0763e',
          routine: body.routine ?? null,
          exercise: body.exercise ?? 73,
          repetitions: String(body.repetitions ?? 8),
          repetitions_unit: body.repetitions_unit ?? 1,
          weight: String(body.weight ?? 60),
          weight_unit: body.weight_unit ?? 1,
          rir: body.rir ?? null,
          notes: body.notes ?? '',
        };
        workoutLogs.push(created);
        sendJson(res, 201, created);
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/v2/exerciseinfo/') {
        sendJson(res, 200, { count: exercises.length, results: exercises });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/v2/weightentry/') {
        sendJson(res, 200, { count: weightEntries.length, results: weightEntries });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/v2/weightentry/') {
        const body = await readJsonBody(req);
        const created = {
          id: `01a2a225-0000-7000-8000-00000000040${weightEntries.length + 1}`,
          date: body.date ?? '2026-12-23',
          weight: String(body.weight ?? 75),
        };
        weightEntries.push(created);
        sendJson(res, 201, created);
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/v2/nutritionplan/') {
        sendJson(res, 200, { count: nutritionPlans.length, results: nutritionPlans });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/v2/setting-weightunit/') {
        sendJson(res, 200, {
          results: [
            { id: 3, name: 'Body Weight' },
            { id: 1, name: 'kg' },
            { id: 2, name: 'lb' },
          ],
        });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/v2/setting-repetitionunit/') {
        sendJson(res, 200, {
          results: [
            { id: 6, name: 'Kilometers' },
            { id: 1, name: 'Repetitions' },
          ],
        });
        return;
      }

      sendJson(res, 404, { detail: `Unhandled wger path: ${url.pathname}` });
    })();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    port: address.port,
    workoutLogs,
    weightEntries,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
