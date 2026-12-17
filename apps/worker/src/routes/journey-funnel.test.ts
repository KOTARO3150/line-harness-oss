import { describe, expect, test, vi } from 'vitest';
import { Hono } from 'hono';

vi.mock('@line-crm/db', () => ({
  getJourneyFunnel: vi.fn(async (_db: unknown, accountId: string, since: string) => ({
    since,
    accountId,
    counts: { registered: 3 },
    stops: {},
    forms: [],
  })),
}));

import { journeyFunnel, jstSince } from './journey-funnel.js';

function appAs(role: 'owner' | 'admin' | 'staff' | null) {
  const app = new Hono();
  app.use('*', async (c, next) => {
    if (role) c.set('staff' as never, { id: 's', name: 's', role } as never);
    await next();
  });
  app.route('/', journeyFunnel as unknown as Hono);
  return app;
}

const env = { DB: {} };

describe('GET /api/journey-funnel', () => {
  test('owner は人数を受け取れる', async () => {
    const res = await appAs('owner').request('/api/journey-funnel?accountId=acc&days=30', {}, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; data: { days: number; counts: { registered: number } } };
    expect(body.success).toBe(true);
    expect(body.data.days).toBe(30);
    expect(body.data.counts.registered).toBe(3);
  });

  test('owner 以外は見られない', async () => {
    for (const role of ['admin', 'staff', null] as const) {
      const res = await appAs(role).request('/api/journey-funnel?accountId=acc', {}, env);
      expect(res.status).toBe(403);
    }
  });

  test('accountId が無い・日数がおかしいときは断る', async () => {
    const app = appAs('owner');
    expect((await app.request('/api/journey-funnel', {}, env)).status).toBe(400);
    expect((await app.request('/api/journey-funnel?accountId=a&days=0', {}, env)).status).toBe(400);
    expect((await app.request('/api/journey-funnel?accountId=a&days=1.5', {}, env)).status).toBe(400);
    expect((await app.request('/api/journey-funnel?accountId=a&days=999', {}, env)).status).toBe(400);
  });
});

describe('jstSince', () => {
  test('日本時間で何日前かを、+09:00 なしの書き方で返す', () => {
    // 2026-12-17 00:30 (UTC) = 2026-12-17 09:30 (日本時間)
    expect(jstSince(30, new Date('2026-12-17T00:30:00Z'))).toBe('2026-11-17T09:30:00.000');
  });
});
