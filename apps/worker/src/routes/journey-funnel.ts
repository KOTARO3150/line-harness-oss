import { Hono } from 'hono';
import { getJourneyFunnel } from '@line-crm/db';
import type { Env } from '../index.js';
import { requireRole } from '../middleware/role-guard.js';

export const journeyFunnel = new Hono<Env>();

/** 日本時間の「今から days 日前」を、friends.created_at と同じ書き方（+09:00 なし）で返す */
export function jstSince(days: number, now: Date = new Date()): string {
  const jst = new Date(now.getTime() + 9 * 60 * 60_000 - days * 24 * 60 * 60_000);
  return jst.toISOString().slice(0, -1); // 末尾の Z を落とす
}

// お客様の流れ（登録 → 相談 → 予約）を段階ごとの人数で返す。
// 読むだけで、名前や回答は返さない。ただし全お客様が対象なので owner 限定にする。
//
// GET /api/journey-funnel?accountId=<id>&days=30
journeyFunnel.get('/api/journey-funnel', requireRole('owner'), async (c) => {
  const accountId = c.req.query('accountId');
  if (!accountId) {
    return c.json({ success: false, error: 'accountId required' }, 400);
  }
  const daysRaw = c.req.query('days') ?? '30';
  const days = Number(daysRaw);
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    return c.json({ success: false, error: 'days must be an integer between 1 and 365' }, 400);
  }
  const data = await getJourneyFunnel(c.env.DB, accountId, jstSince(days));
  return c.json({ success: true, data: { days, ...data } });
});
