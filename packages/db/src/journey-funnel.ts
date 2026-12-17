// =============================================================================
// お客様の流れ（登録 → 相談 → 予約）を段階ごとに数える
// =============================================================================
//
// 目的: 「お客様がどこで止まっているか」を、数字で見つける。
//
// 数え方（コホート方式）:
//   期間内に友だち登録した人を 1 つのグループとし、その人たちが
//   「その後どこまで進んだか」を、期間に関係なく数える。
//   こうすると、表ごとに時刻の書き方（日本時間 / 世界標準時）が違っても、
//   期間の判定は friends.created_at の 1 か所だけで済む。
//
// 守ること:
//   - 返すのは人数だけ。名前・LINE ID・フォームの回答・相談内容は一切返さない
//     （健康に関わる情報を含むため）。
//   - 読むだけ。どの表にも書き込まない。
//
// 時刻の注意:
//   friends.created_at は日本時間を「+09:00 なし」で保存している行が多い。
//   since も同じ書き方（日本時間・オフセットなし）で渡すこと。
//   julianday() で比べるので、+09:00 付きの行が混ざっても誤差は最大 9 時間。
//   30 日単位の集計なので許容する。

export interface JourneyFunnelCounts {
  /** 期間内に友だち登録した人数 */
  registered: number;
  /** そのうち、今もブロックしていない人数 */
  stillFollowing: number;
  /** 店から 1 通でもメッセージが届いた人数（あいさつが届いているかの確認用） */
  receivedMessage: number;
  /** 自分から 1 回でもトークを送った人数 */
  talked: number;
  /** どれかのフォームを開いた人数 */
  openedForm: number;
  /** どれかのフォームを送信した人数 */
  submittedForm: number;
  /** 予約した人数（この仕組みの予約、またはプロライン経由で取り込んだ予約） */
  booked: number;
}

/** 一人ひとりの「いちばん先まで進んだ段階」ごとの人数。合計は registered と一致する。 */
export interface JourneyStopCounts {
  /** 登録しただけ（話しかけず、フォームも開かず、予約もしていない） */
  registeredOnly: number;
  /** トークは送ったが、フォームを開いていない */
  talkedOnly: number;
  /** フォームを開いたが、送信していない */
  openedNotSubmitted: number;
  /** フォームを送ったが、予約していない */
  submittedNotBooked: number;
  /** 予約まで進んだ */
  booked: number;
}

export interface JourneyFormRow {
  formId: string;
  formName: string;
  opened: number;
  submitted: number;
}

export interface JourneyFunnel {
  since: string;
  counts: JourneyFunnelCounts;
  stops: JourneyStopCounts;
  forms: JourneyFormRow[];
}

// 各段階に「進んだか」の判定。外側の `friends f` を参照する。
const RECEIVED = `EXISTS (SELECT 1 FROM messages_log m WHERE m.friend_id = f.id AND m.direction = 'outgoing')`;
const TALKED = `EXISTS (SELECT 1 FROM messages_log m WHERE m.friend_id = f.id AND m.direction = 'incoming')`;
const OPENED = `EXISTS (SELECT 1 FROM form_opens o WHERE o.friend_id = f.id)`;
const SUBMITTED = `EXISTS (SELECT 1 FROM form_submissions s WHERE s.friend_id = f.id)`;
const BOOKED = `(
  EXISTS (SELECT 1 FROM bookings b WHERE b.friend_id = f.id)
  OR EXISTS (SELECT 1 FROM external_bookings e WHERE e.friend_id = f.id AND e.status != 'cancelled')
)`;

const COHORT = `f.line_account_id = ? AND julianday(f.created_at) >= julianday(?)`;

function n(v: unknown): number {
  return typeof v === 'number' ? v : Number(v ?? 0) || 0;
}

export async function getJourneyFunnel(
  db: D1Database,
  lineAccountId: string,
  since: string,
): Promise<JourneyFunnel> {
  const countsRow = await db
    .prepare(
      `SELECT
         COUNT(*) AS registered,
         SUM(CASE WHEN f.is_following = 1 THEN 1 ELSE 0 END) AS still_following,
         SUM(CASE WHEN ${RECEIVED} THEN 1 ELSE 0 END) AS received_message,
         SUM(CASE WHEN ${TALKED} THEN 1 ELSE 0 END) AS talked,
         SUM(CASE WHEN ${OPENED} THEN 1 ELSE 0 END) AS opened_form,
         SUM(CASE WHEN ${SUBMITTED} THEN 1 ELSE 0 END) AS submitted_form,
         SUM(CASE WHEN ${BOOKED} THEN 1 ELSE 0 END) AS booked
       FROM friends f
       WHERE ${COHORT}`,
    )
    .bind(lineAccountId, since)
    .first<Record<string, unknown>>();

  // いちばん先の段階を 1 つだけ選ぶ（予約 > 送信 > 開いた > 話しかけた > 登録のみ）
  const stopRows = await db
    .prepare(
      `SELECT stage, COUNT(*) AS cnt FROM (
         SELECT CASE
           WHEN ${BOOKED} THEN 'booked'
           WHEN ${SUBMITTED} THEN 'submittedNotBooked'
           WHEN ${OPENED} THEN 'openedNotSubmitted'
           WHEN ${TALKED} THEN 'talkedOnly'
           ELSE 'registeredOnly'
         END AS stage
         FROM friends f
         WHERE ${COHORT}
       ) GROUP BY stage`,
    )
    .bind(lineAccountId, since)
    .all<{ stage: keyof JourneyStopCounts; cnt: unknown }>();

  const stops: JourneyStopCounts = {
    registeredOnly: 0,
    talkedOnly: 0,
    openedNotSubmitted: 0,
    submittedNotBooked: 0,
    booked: 0,
  };
  for (const r of stopRows.results ?? []) {
    if (r.stage in stops) stops[r.stage] = n(r.cnt);
  }

  // フォームごとに「開いた人」と「送った人」。開いたのに送らない人が多いフォームが要注意。
  const formRows = await db
    .prepare(
      `SELECT fm.id AS form_id, fm.name AS form_name,
         (SELECT COUNT(DISTINCT o.friend_id) FROM form_opens o
            JOIN friends f ON f.id = o.friend_id
           WHERE o.form_id = fm.id AND ${COHORT}) AS opened,
         (SELECT COUNT(DISTINCT s.friend_id) FROM form_submissions s
            JOIN friends f ON f.id = s.friend_id
           WHERE s.form_id = fm.id AND ${COHORT}) AS submitted
       FROM forms fm
       ORDER BY opened DESC, fm.name`,
    )
    .bind(lineAccountId, since, lineAccountId, since)
    .all<{ form_id: string; form_name: string; opened: unknown; submitted: unknown }>();

  const forms: JourneyFormRow[] = (formRows.results ?? [])
    .map((r) => ({ formId: r.form_id, formName: r.form_name, opened: n(r.opened), submitted: n(r.submitted) }))
    .filter((r) => r.opened > 0 || r.submitted > 0);

  const c = countsRow ?? {};
  return {
    since,
    counts: {
      registered: n(c.registered),
      stillFollowing: n(c.still_following),
      receivedMessage: n(c.received_message),
      talked: n(c.talked),
      openedForm: n(c.opened_form),
      submittedForm: n(c.submitted_form),
      booked: n(c.booked),
    },
    stops,
    forms,
  };
}
