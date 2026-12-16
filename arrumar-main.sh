#!/usr/bin/env bash
set -euo pipefail

git checkout main
git pull --rebase origin main || true

if [ -d ".github/workflows" ]; then
  find .github/workflows -maxdepth 1 -type f \( -name "*.yml" -o -name "*.yaml" \) ! -name "playstore.yml" -delete
fi

rm -rf _build _cap_build _web ZapNick.apk ZapNick-PlayStore.aab ZapNick-Web.zip

git add -A
git commit -m "chore: atualizar ZapNick v6.4.0 (AdMob, E2EE, sessao unica e LoRa)" || true
git push origin main
echo "✅ Branch main atualizado e nova versao em compilacao."
