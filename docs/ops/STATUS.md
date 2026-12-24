# 鈴木薬舗 LINE 業務 — 進捗と未完了（引き継ぎの正本）

どの会話・どの環境の Claude も、作業の最初にこれを読み、区切りで更新する（`hikitsugi` スキル）。
店主は判断・承認だけをする。

最終更新：2026-12-24（Mac の Claude Code + Chrome）

## 未完了

| # | 仕事 | 必要な環境 | 状態 | 資料 |
|---|---|---|---|---|
| P1 | プロライン：ブロック解除で旧メニュー（8:基本リッチメニュー(6分割)）が付く件を直す | **ブラウザ**（Mac の Claude Code + Chrome） | **店主の確認待ち**。L Harness の自動化は 0 件。今の「全員のデフォルト」自体が 6 ボタンで、緑・3ボタンはデフォルトでないと判明。店主の LINE の左上が「予約する」か「商品のご予約」かで切り分ける | `docs/ops/proline/old-menu-investigation.md` |
| P2 | 既に旧メニューが付いた人（店主含む）の個別割り当てを外す | 管理画面（店主の承認後） | P1 のあと | 同上 |
| R1 | 1/7 に「お客様の流れ」を点検 | どこでも（数字は店主のスクショ） | クラウド会話にお知らせ設定済み | `nagare-tenken` スキル |
| L1 | 在庫リスト | — | TOWA レジ連携のあとに検討 | `monshin-sheet` |

## 完了（直近）
- 2026-12-24：プロライン作業の起動は `~/Developer/suzuki-ops/scripts/proline-session.sh`（初回は clone から。docs/ops/proline/README.md）。
- 2026-12-24：商品予約フォーム＋予約カード、登録時の概要メッセージ、電話番号チェック（PR #8）、
  お客様画面の見出し「鈴木薬舗」（PR #9）。本番の設定変更の記録は `docs/ops/2026-12-24-production-changes.md`。
- スキル6つ（`.claude/skills/`）。

## 決まりごと
- 管理画面：普段は https://suzuki-yakupo-admin.pages.dev 。自動更新される最新版は https://suzuki-pharmacy-admin.pages.dev （違いは `docs/ops/proline/old-menu-investigation.md`）。
- 店名は「鈴木薬舗」。文の決まりは `docs/ops/shop-rules.md`。
- 一斉配信・削除・課金・復元しにくい変更は、店主の承認なしに行わない。パスワードは扱わない。
