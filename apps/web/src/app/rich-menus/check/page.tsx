'use client'

import { useState } from 'react'
import Link from 'next/link'
import Header from '@/components/layout/header'
import { fetchApi } from '@/lib/api'
import { useAccount } from '@/contexts/account-context'

// 「古いメニュー（プロラインが一人ずつ付けたもの）が残っているお客様」を数え、
// 必要ならその個別の付け方を外して、全員に新しい標準メニューが出るようにする画面。
//
// 1. 点検: LINE に一人ずつ問い合わせて数えるだけ。何も変えない。
// 2. 切り替え: 下見（人数だけ）→ 確認 → 実行、の順でしか進めない。
//    メニュー本体は消さない。プロライン側で割り当て直せば元に戻る。

type AuditPage = {
  scanned: number
  nextOffset: number | null
  counts: Record<string, number>
  failed: number
  ranOutOfTime: boolean
}

type UnlinkResult = {
  dryRun: boolean
  total?: number
  message?: string
  fallbackRichMenuId?: string
}

export default function RichMenuCheckPage() {
  const { selectedAccountId, selectedAccount } = useAccount()

  const [auditing, setAuditing] = useState(false)
  const [scanned, setScanned] = useState(0)
  const [counts, setCounts] = useState<Record<string, number> | null>(null)
  const [failed, setFailed] = useState(0)
  const [auditError, setAuditError] = useState('')

  const [prolineDone, setProlineDone] = useState(false)
  const [preview, setPreview] = useState<UnlinkResult | null>(null)
  const [working, setWorking] = useState(false)
  const [result, setResult] = useState<UnlinkResult | null>(null)
  const [switchError, setSwitchError] = useState('')

  const runAudit = async () => {
    if (!selectedAccountId) return
    setAuditing(true)
    setAuditError('')
    setCounts(null)
    setScanned(0)
    setFailed(0)
    const total: Record<string, number> = {}
    let offset: number | null = 0
    let seen = 0
    let failures = 0
    try {
      // 1 回に 40 人ずつしか問い合わせられないので、最後まで繰り返す
      for (let guard = 0; offset !== null && guard < 500; guard++) {
        const res: { success: boolean; data?: AuditPage; error?: string } = await fetchApi(
          '/api/rich-menu-groups/audit-links',
          { method: 'POST', body: JSON.stringify({ accountId: selectedAccountId, offset }) },
        )
        if (!res.success || !res.data) throw new Error(res.error ?? '点検に失敗しました')
        for (const [k, v] of Object.entries(res.data.counts)) total[k] = (total[k] ?? 0) + v
        seen += res.data.scanned
        failures += res.data.failed
        setScanned(seen)
        offset = res.data.nextOffset
      }
      setCounts(total)
      setFailed(failures)
    } catch (e) {
      setAuditError(e instanceof Error ? e.message : '点検に失敗しました')
    } finally {
      setAuditing(false)
    }
  }

  const unlink = async (dryRun: boolean) => {
    if (!selectedAccountId) return
    setWorking(true)
    setSwitchError('')
    try {
      const res: { success: boolean; data?: UnlinkResult; error?: string } = await fetchApi(
        `/api/line-accounts/${encodeURIComponent(selectedAccountId)}/rich-menu/unlink-all`,
        { method: 'POST', body: JSON.stringify({ tagId: null, dryRun }) },
      )
      if (!res.success || !res.data) throw new Error(res.error ?? '失敗しました')
      if (dryRun) setPreview(res.data)
      else setResult(res.data)
    } catch (e) {
      setSwitchError(e instanceof Error ? e.message : '失敗しました')
    } finally {
      setWorking(false)
    }
  }

  const runSwitch = () => {
    if (!preview?.total) return
    const ok = window.confirm(
      `${preview.total}人のお客様のメニューを、新しい標準メニューに切り替えます。\n` +
        'お客様のLINE画面が変わります。よろしいですか？',
    )
    if (ok) void unlink(false)
  }

  const linked = counts ? Object.entries(counts).filter(([k]) => k !== 'none') : []
  const linkedTotal = linked.reduce((a, [, v]) => a + v, 0)
  const noneCount = counts?.none ?? 0

  return (
    <main className="p-6 max-w-3xl mx-auto">
      <Header
        title="古いメニューの点検"
        description="前のメニューが一人ずつ付いたままのお客様を数え、必要なら新しいメニューに切り替えます"
      />
      <p className="mt-1 text-sm text-gray-600">
        対象のアカウント：<span className="font-bold">{selectedAccount?.displayName ?? selectedAccount?.name ?? '未選択'}</span>
        <Link href="/rich-menus" className="ml-3 text-[#06C755] underline">リッチメニューに戻る</Link>
      </p>

      {/* 1. 点検 */}
      <section className="mt-6 rounded-lg border border-gray-200 bg-white p-5">
        <h2 className="text-base font-bold text-gray-900">1. 点検する（何も変えません）</h2>
        <p className="mt-1 text-sm text-gray-600">
          LINEに一人ずつ問い合わせて、誰にどのメニューが付いているかを数えます。人数が多いと1〜2分かかります。
        </p>
        <button
          onClick={runAudit}
          disabled={auditing || !selectedAccountId}
          className="mt-3 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          style={{ backgroundColor: '#06C755' }}
        >
          {auditing ? `点検中…（${scanned}人まで確認）` : '点検する'}
        </button>
        {auditError && <p className="mt-3 text-sm text-red-600">{auditError}</p>}

        {counts && (
          <div className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between border-b border-gray-100 py-2">
              <span>新しい標準メニューが出ている人（個別の付け方なし）</span>
              <span className="font-bold">{noneCount}人</span>
            </div>
            <div className="flex justify-between border-b border-gray-100 py-2">
              <span>メニューが一人ずつ付いている人（古いメニューの可能性）</span>
              <span className="font-bold text-amber-700">{linkedTotal}人</span>
            </div>
            {linked.length > 0 && (
              <details className="text-xs text-gray-500">
                <summary className="cursor-pointer">付いているメニューの内訳（メニュー番号ごと）</summary>
                <ul className="mt-1 space-y-0.5">
                  {linked.sort((a, b) => b[1] - a[1]).map(([id, n]) => (
                    <li key={id}>
                      <code>{id}</code>：{n}人
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {failed > 0 && <p className="text-xs text-amber-700">確認できなかった人：{failed}人（もう一度点検すると数えられることがあります）</p>}
          </div>
        )}
      </section>

      {/* 2. 切り替え */}
      <section className="mt-6 rounded-lg border border-gray-200 bg-white p-5">
        <h2 className="text-base font-bold text-gray-900">2. 新しいメニューに切り替える</h2>
        <p className="mt-1 text-sm text-gray-600">
          一人ずつ付いているメニューを外し、全員に新しい標準メニューが出るようにします。メニュー本体は消しません。
        </p>

        <label className="mt-4 flex items-start gap-2 text-sm text-gray-800">
          <input type="checkbox" className="mt-1" checked={prolineDone} onChange={(e) => setProlineDone(e.target.checked)} />
          <span>
            プロラインの<strong>シナリオごとのリッチメニュー指定</strong>を「なし」にした
            <span className="block text-xs text-gray-500">
              これが残っていると、切り替えてもプロラインがまた古いメニューを付け直してしまいます。
            </span>
          </span>
        </label>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={() => void unlink(true)}
            disabled={working || !selectedAccountId}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 disabled:opacity-50"
          >
            下見（人数だけ確認）
          </button>
          <button
            onClick={runSwitch}
            disabled={working || !prolineDone || !preview?.total || !!result}
            className="rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            style={{ backgroundColor: '#E5484D' }}
          >
            切り替えを実行する
          </button>
        </div>
        {!prolineDone && preview && (
          <p className="mt-2 text-xs text-gray-500">実行するには、上のチェックを入れてください。</p>
        )}

        {preview && (
          <p className="mt-3 text-sm text-gray-800">
            下見の結果：今友だちになっている<strong>{preview.total}人全員</strong>に対して、一人ずつの付け方を外します（まだ何も変えていません）
            <span className="block text-xs text-gray-500">
              もともと一人ずつの付け方が無い人は、外しても何も変わりません。実際に画面が変わるのは、点検で「一人ずつ付いている」と出た人だけです。
            </span>
          </p>
        )}
        {result && (
          <p className="mt-3 rounded bg-green-50 p-3 text-sm text-green-800">
            切り替えました。ご自分のスマホでLINEを開き直して、下のメニューが新しいものになっているか確かめてください。
          </p>
        )}
        {switchError && <p className="mt-3 text-sm text-red-600">{switchError}</p>}

        <p className="mt-4 text-xs text-gray-500">
          元に戻したいとき：プロラインで「基本リッチメニュー」を元のメニューに戻し、「全ユーザーのリッチメニューを変更」を選ぶと、1分ほどで戻ります。
        </p>
      </section>
    </main>
  )
}
