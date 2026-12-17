#!/usr/bin/env bash
set -euo pipefail

MSG="${1:-release: atualizar ZapNick v8.0.0 Fusion na main}"

git checkout main
git pull --rebase origin main || true
rm -rf _site _web _build

git add -A
if git diff --cached --quiet; then
  git commit --allow-empty -m "$MSG"
else
  git commit -m "$MSG"
fi

git push origin main
echo "Branch main atualizada! Acompanhe a seta verde na aba Actions do GitHub."