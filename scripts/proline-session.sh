#!/bin/bash
# プロライン作業用の Claude を Mac で起動する。店主はこれを実行するだけ。
#
# 業務用の資料は KOTARO3150/line-harness-oss にある。開発用の ~/Developer/line-harness-oss
# （取得元が別リポジトリで、手元の変更もある）には触らず、専用の置き場を使う。
set -e
# Claude Code の標準の入れ場所（PATH に無くても見つける）
export PATH="$HOME/.local/bin:$PATH"
OPS_DIR="${SUZUKI_OPS_DIR:-$HOME/Developer/suzuki-ops}"
OPS_URL="https://github.com/KOTARO3150/line-harness-oss.git"

if [ ! -d "$OPS_DIR/.git" ]; then
  echo "初回の準備：業務用の資料を $OPS_DIR に取り込みます"
  git clone -q "$OPS_URL" "$OPS_DIR"
fi
cd "$OPS_DIR"
git checkout -q main 2>/dev/null || true
git pull -q --ff-only origin main || echo "（最新の取り込みに失敗。今ある資料で続けます）"
if ! command -v claude >/dev/null 2>&1; then
  echo "Claude Code（ターミナル版）が入っていません。次の1行で入れてから、もう一度このスクリプトを実行してください："
  echo "  curl -fsSL https://claude.ai/install.sh | bash"
  exit 1
fi
exec claude --chrome "docs/ops/STATUS.md を読み、ブラウザが必要な未完了の仕事を proline-ops スキルで進めて。"
