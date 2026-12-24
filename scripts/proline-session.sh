#!/bin/bash
# プロライン作業用の Claude を Mac で起動する。店主はこれを実行するだけ。
set -e
REPO="${LINE_HARNESS_REPO:-$HOME/Developer/line-harness-oss}"
cd "$REPO"
git fetch -q origin main && git merge -q --ff-only origin/main || echo "（最新の取り込みに失敗。今ある資料で続けます）"
exec claude --chrome "docs/ops/STATUS.md を読み、ブラウザが必要な未完了の仕事を proline-ops スキルで進めて。"
