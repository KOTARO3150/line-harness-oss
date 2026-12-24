# プロライン業務を AI に任せるための実行基盤

## どの環境で何ができるか（2026-12-24 確認）

| 環境 | プロラインを操作 | GitHub・資料 | 備考 |
|---|---|---|---|
| **Mac の Claude Code（ターミナル）＋ Claude in Chrome** | ✅ ログイン済みの Chrome をそのまま使う | ✅ 業務用の置き場 `~/Developer/suzuki-ops`（KOTARO3150 の main） | **プロライン作業の標準環境**。`claude --chrome` で起動（公式ドキュメントで確認済み） |
| Mac の Claude デスクトップアプリ | 未確認 | 未確認 | Chrome 連携の公式記載は CLI と VS Code のみ。確認できたらここを更新 |
| クラウド（claude.ai/code の会話） | ❌ Mac の Chrome に届かない。autosns.jp への通信も不可 | ✅ | コード・資料・下書き・GitHub 作業向き |

Claude in Chrome の条件（公式）：拡張機能 1.0.36 以上、Claude Code と同じ claude.ai アカウント・組織でサインイン、
Chrome が起動していること。ログイン画面や CAPTCHA では Claude が止まって店主に頼む。

## 店主が一度だけやること（初回）
1. Chrome に「Claude in Chrome」拡張機能を入れ、Claude と同じアカウントでサインインする。
2. ターミナルで次を実行する（業務用の置き場を作って起動する）：
   `git clone https://github.com/KOTARO3150/line-harness-oss.git ~/Developer/suzuki-ops && ~/Developer/suzuki-ops/scripts/proline-session.sh`
   初回に出る案内で「Yes, use my browser」を選ぶ（以後は Chrome 連携が自動で ON）。
3. Chrome でプロラインにログインしておく。

## 毎回の流れ
- 店主：ターミナルで `~/Developer/suzuki-ops/scripts/proline-session.sh` を実行するだけ。
  最新の資料を取り込み、`docs/ops/STATUS.md` の「ブラウザ」の仕事から Claude が始める。
- クラウドの Claude：プロラインの操作が必要になったら `hikitsugi` スキルで STATUS.md に積み、
  店主には「Mac で proline-session.sh を実行してください」とだけ伝える。

## 注意：Mac の ~/Developer/line-harness-oss は使わない
そのフォルダの取得元は元の OSS（Shudesu/line-harness-oss）で、手元の変更もある（2026-09 引き継ぎ記録参照）。
業務用の資料はそこに届かないため、プロライン作業は `~/Developer/suzuki-ops` で行う。開発用フォルダの取り込み・統合は別の判断。
