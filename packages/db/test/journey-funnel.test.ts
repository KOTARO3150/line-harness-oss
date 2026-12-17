import { describe, expect, test, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getJourneyFunnel } from '../src/journey-funnel.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = join(__dirname, '..');
const MIGRATIONS_DIR = join(PKG_ROOT, 'migrations');
const BENIGN = /duplicate column name|already exists/i;

function execSafe(db: Database.Database, sql: string): void {
  for (const stmt of sql.split(/;\s*(?:\r?\n|$)/).map((s) => s.trim()).filter(Boolean)) {
    try {
      db.exec(stmt);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!BENIGN.test(msg)) throw err;
    }
  }
}

function setupDb(): Database.Database {
  const db = new Database(':memory:');
  execSafe(db, readFileSync(join(PKG_ROOT, 'schema.sql'), 'utf8'));
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
    execSafe(db, readFileSync(join(MIGRATIONS_DIR, file), 'utf8'));
  }
  db.pragma('foreign_keys = OFF');
  return db;
}

function asD1(sqlite: Database.Database): D1Database {
  return {
    prepare(query: string) {
      const stmt = sqlite.prepare(query);
      const make = (params: unknown[]) => ({
        async first<T>() {
          return (stmt.get(...params) as T) ?? null;
        },
        async all<T>() {
          return { results: stmt.all(...params) as T[], success: true, meta: {} };
        },
      });
      return { bind: (...params: unknown[]) => make(params), ...make([]) };
    },
  } as unknown as D1Database;
}

const ACC = 'acc-1';
const OTHER = 'acc-2';
const SINCE = '2026-11-01T00:00:00.000';

let sqlite: Database.Database;
let db: D1Database;

function friend(id: string, createdAt: string, opts: { account?: string; following?: number } = {}): void {
  sqlite
    .prepare(
      `INSERT INTO friends (id, line_user_id, display_name, is_following, line_account_id, created_at, updated_at)
       VALUES (?, ?, 'テスト', ?, ?, ?, ?)`,
    )
    .run(id, `U-${id}`, opts.following ?? 1, opts.account ?? ACC, createdAt, createdAt);
}
function msg(friendId: string, direction: 'incoming' | 'outgoing'): void {
  sqlite
    .prepare(`INSERT INTO messages_log (id, friend_id, direction, message_type, content) VALUES (?, ?, ?, 'text', 'x')`)
    .run(`m-${friendId}-${direction}-${Math.random()}`, friendId, direction);
}
function form(id: string, name: string): void {
  sqlite.prepare(`INSERT INTO forms (id, name) VALUES (?, ?)`).run(id, name);
}
function opened(formId: string, friendId: string): void {
  sqlite.prepare(`INSERT INTO form_opens (id, form_id, friend_id) VALUES (?, ?, ?)`).run(`o-${Math.random()}`, formId, friendId);
}
function submitted(formId: string, friendId: string): void {
  sqlite.prepare(`INSERT INTO form_submissions (id, form_id, friend_id) VALUES (?, ?, ?)`).run(`s-${Math.random()}`, formId, friendId);
}
function booking(friendId: string): void {
  sqlite
    .prepare(
      `INSERT INTO bookings (id, line_account_id, friend_id, staff_id, menu_id, starts_at, ends_at, block_ends_at, status, price_at_booking, requested_at)
       VALUES (?, ?, ?, 'st', 'mn', '2026-12-01T01:00:00Z', '2026-12-01T02:00:00Z', '2026-12-01T02:00:00Z', 'requested', 0, '2026-11-20T00:00:00Z')`,
    )
    .run(`b-${friendId}`, ACC, friendId);
}
function externalBooking(friendId: string, status: 'scheduled' | 'cancelled'): void {
  sqlite
    .prepare(
      `INSERT INTO external_bookings (id, line_account_id, friend_id, starts_at, status, created_by_staff_id, created_at, updated_at)
       VALUES (?, ?, ?, '2026-12-02T01:00:00Z', ?, 'st', 'x', 'x')`,
    )
    .run(`e-${friendId}`, ACC, friendId, status);
}

beforeEach(() => {
  sqlite = setupDb();
  db = asD1(sqlite);
  form('f-first', 'はじめての相談前かんたん確認');
  form('f-other', '使われていないフォーム');
});

describe('getJourneyFunnel', () => {
  test('段階ごとの人数と、どこで止まったかを数える', async () => {
    // 登録しただけ（ブロック済み）
    friend('a', '2026-11-05T10:00:00.000', { following: 0 });
    // 店からあいさつが届き、自分からも話しかけた
    friend('b', '2026-11-06T10:00:00.000');
    msg('b', 'outgoing');
    msg('b', 'incoming');
    // フォームを開いたが送っていない
    friend('c', '2026-11-07T10:00:00.000');
    opened('f-first', 'c');
    // フォームを送ったが予約していない
    friend('d', '2026-11-08T10:00:00.000');
    opened('f-first', 'd');
    submitted('f-first', 'd');
    // この仕組みで予約
    friend('e', '2026-11-09T10:00:00.000');
    opened('f-first', 'e');
    submitted('f-first', 'e');
    booking('e');
    // プロライン取込の予約（フォームは通っていない）
    friend('g', '2026-11-10T10:00:00.000');
    externalBooking('g', 'scheduled');

    const r = await getJourneyFunnel(db, ACC, SINCE);

    expect(r.counts).toEqual({
      registered: 6,
      stillFollowing: 5,
      receivedMessage: 1,
      talked: 1,
      openedForm: 3,
      submittedForm: 2,
      booked: 2,
    });
    expect(r.stops).toEqual({
      registeredOnly: 1,
      talkedOnly: 1,
      openedNotSubmitted: 1,
      submittedNotBooked: 1,
      booked: 2,
    });
    // 止まった段階の合計は登録人数と一致する
    expect(Object.values(r.stops).reduce((a, b) => a + b, 0)).toBe(r.counts.registered);
  });

  test('期間より前の登録と、別アカウントの人は数えない', async () => {
    friend('old', '2026-10-31T23:59:59.000');
    friend('other', '2026-11-05T10:00:00.000', { account: OTHER });
    friend('in', '2026-11-01T00:00:00.000');
    opened('f-first', 'old');

    const r = await getJourneyFunnel(db, ACC, SINCE);
    expect(r.counts.registered).toBe(1);
    expect(r.counts.openedForm).toBe(0);
  });

  test('取り消したプロライン予約は予約に数えない', async () => {
    friend('x', '2026-11-05T10:00:00.000');
    externalBooking('x', 'cancelled');
    const r = await getJourneyFunnel(db, ACC, SINCE);
    expect(r.counts.booked).toBe(0);
    expect(r.stops.registeredOnly).toBe(1);
  });

  test('フォームごとに開いた人・送った人を出し、誰も触っていないフォームは出さない', async () => {
    friend('c', '2026-11-07T10:00:00.000');
    opened('f-first', 'c');
    opened('f-first', 'c'); // 同じ人が 2 回開いても 1 人
    friend('d', '2026-11-08T10:00:00.000');
    opened('f-first', 'd');
    submitted('f-first', 'd');

    const r = await getJourneyFunnel(db, ACC, SINCE);
    expect(r.forms).toEqual([
      { formId: 'f-first', formName: 'はじめての相談前かんたん確認', opened: 2, submitted: 1 },
    ]);
  });

  test('名前や回答の中身は結果に含めない', async () => {
    friend('d', '2026-11-08T10:00:00.000');
    submitted('f-first', 'd');
    const r = await getJourneyFunnel(db, ACC, SINCE);
    const text = JSON.stringify(r);
    expect(text).not.toContain('テスト');
    expect(text).not.toContain('U-d');
  });

  test('誰もいなければ全部 0', async () => {
    const r = await getJourneyFunnel(db, ACC, SINCE);
    expect(r.counts.registered).toBe(0);
    expect(r.counts.booked).toBe(0);
    expect(r.forms).toEqual([]);
  });
});
