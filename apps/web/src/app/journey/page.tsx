'use client'

import { useCallback, useEffect, useState } from 'react'
import Header from '@/components/layout/header'
import { fetchApi } from '@/lib/api'
import { useAccount } from '@/contexts/account-context'

type Funnel = {
  days: number
  since: string
  counts: {
    registered: number
    stillFollowing: number
    receivedMessage: number
    talked: number
    openedForm: number
    submittedForm: number
    booked: number
  }
  stops: {
    registeredOnly: number
    talkedOnly: number
    openedNotSubmitted: number
    submittedNotBooked: number
    booked: number
  }
  forms: { formId: string; formName: string; opened: number; submitted: number }[]
}

const PERIODS = [7, 30, 90] as const

function pct(part: number, whole: number): string {
  if (whole <= 0) return '—'
  return `${Math.round((part / whole) * 100)}%`
}

export default function JourneyPage() {
  const { selectedAccountId } = useAccount()
  const [days, setDays] = useState<number>(30)
  const [data, setData] = useState<Funnel | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!selectedAccountId) return
    setLoading(true)
    setError('')
    try {
      const res = await fetchApi<{ success: boolean; data?: Funnel; error?: string }>(
        `/api/journey-funnel?accountId=${encodeURIComponent(selectedAccountId)}&days=${days}`,
      )
      if (res.success && res.data) setData(res.data)
      else setError(res.error ?? '読み込みに失敗しました')
    } catch (e) {
      setError(e instanceof Error ? e.message : '読み込みに失敗しました')
    } finally {
      setLoading(false)
    }
  }, [selectedAccountId, days])

  useEffect(() => {
    void load()
  }, [load])

  const c = data?.counts
  const s = data?.stops

  // 上から順に「どこまで来たか」。割合は登録した人数に対して。
  const steps = c
    ? [
        { label: '友だち登録した', value: c.registered, note: '' },
        { label: '店からメッセージが届いた', value: c.receivedMessage, note: '0 に近いなら、登録時のあいさつが届いていません' },
        { label: '自分から話しかけた', value: c.talked, note: '' },
        { label: 'フォームを開いた', value: c.openedForm, note: '' },
        { label: 'フォームを送った', value: c.submittedForm, note: '' },
        { label: '予約した', value: c.booked, note: '' },
      ]
    : []

  // 止まっている場所。いちばん多いところが、まず直すべき場所。
  const stopRows = s
    ? [
        { label: '登録しただけ', value: s.registeredOnly, hint: '登録直後に何をすればよいかが伝わっていない可能性' },
        { label: '話しかけたが、フォームは開いていない', value: s.talkedOnly, hint: 'トークでの返答から次の一歩へ案内できているか' },
        { label: 'フォームを開いたが、送っていない', value: s.openedNotSubmitted, hint: 'フォームの途中でやめている。項目の多さ・分かりにくさ' },
        { label: 'フォームを送ったが、予約していない', value: s.submittedNotBooked, hint: '送信後に予約へ案内できているか' },
        { label: '予約まで進んだ', value: s.booked, hint: '' },
      ]
    : []
  const worst = stopRows.filter((r) => r.hint).sort((a, b) => b.value - a.value)[0]

  return (
    <div className="px-4 pt-6 pb-12 sm:px-6 max-w-3xl">
      <Header
        title="お客様の流れ"
        description="期間内に登録したお客様が、どこまで進み、どこで止まっているかを人数で見ます（名前や回答は表示しません）"
      />

      <div className="mt-4 flex gap-2">
        {PERIODS.map((p) => (
          <button
            key={p}
            onClick={() => setDays(p)}
            className={`rounded-full px-4 py-1.5 text-sm border ${
              days === p ? 'bg-[#06C755] text-white border-[#06C755]' : 'bg-white text-gray-700 border-gray-300'
            }`}
          >
            直近{p}日
          </button>
        ))}
      </div>

      {loading && <p className="mt-6 text-sm text-gray-500">読み込み中…</p>}
      {error && <p className="mt-6 text-sm text-red-600">{error}</p>}

      {c && !loading && (
        <>
          {worst && worst.value > 0 && (
            <div className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4">
              <p className="text-sm font-bold text-amber-900">いちばん多く止まっている場所：{worst.label}（{worst.value}人）</p>
              <p className="mt-1 text-sm text-amber-800">{worst.hint}</p>
            </div>
          )}

          <section className="mt-6">
            <h2 className="text-base font-bold text-gray-900">どこまで来たか</h2>
            <p className="text-xs text-gray-500">割合は「友だち登録した人数」に対して。今もブロックしていない人：{c.stillFollowing}人</p>
            <ul className="mt-3 space-y-2">
              {steps.map((st) => (
                <li key={st.label} className="rounded-lg border border-gray-200 bg-white p-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-gray-800">{st.label}</span>
                    <span className="text-sm font-bold text-gray-900">
                      {st.value}人 <span className="font-normal text-gray-500">（{pct(st.value, c.registered)}）</span>
                    </span>
                  </div>
                  <div className="mt-2 h-2 rounded bg-gray-100">
                    <div
                      className="h-2 rounded bg-[#06C755]"
                      style={{ width: c.registered > 0 ? `${Math.min(100, (st.value / c.registered) * 100)}%` : '0%' }}
                    />
                  </div>
                  {st.note && c.registered > 0 && st.value === 0 && <p className="mt-1 text-xs text-amber-700">{st.note}</p>}
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-8">
            <h2 className="text-base font-bold text-gray-900">どこで止まっているか</h2>
            <p className="text-xs text-gray-500">一人ひとりを「いちばん先まで進んだ段階」で1回だけ数えています</p>
            <table className="mt-3 w-full text-sm">
              <tbody>
                {stopRows.map((r) => (
                  <tr key={r.label} className="border-b border-gray-100">
                    <td className="py-2 text-gray-800">{r.label}</td>
                    <td className="py-2 text-right font-bold text-gray-900">{r.value}人</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="mt-8">
            <h2 className="text-base font-bold text-gray-900">フォームごと</h2>
            {data.forms.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">この期間に登録した人は、まだどのフォームも開いていません</p>
            ) : (
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-500">
                    <th className="py-1 font-normal">フォーム</th>
                    <th className="py-1 text-right font-normal">開いた</th>
                    <th className="py-1 text-right font-normal">送った</th>
                    <th className="py-1 text-right font-normal">送った割合</th>
                  </tr>
                </thead>
                <tbody>
                  {data.forms.map((f) => (
                    <tr key={f.formId} className="border-b border-gray-100">
                      <td className="py-2 text-gray-800">{f.formName}</td>
                      <td className="py-2 text-right">{f.opened}人</td>
                      <td className="py-2 text-right">{f.submitted}人</td>
                      <td className="py-2 text-right font-bold">{pct(f.submitted, f.opened)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  )
}
