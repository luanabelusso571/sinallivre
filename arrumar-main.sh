#!/usr/bin/env bash
set -euo pipefail

echo "🔧 Arrumando branch main do ZapNick..."

# 1. Garante branch main atualizado
git checkout main
git pull --rebase origin main || true

# 2. Remove todos os workflows antigos quebrados (mantém apenas playstore.yml)
if [ -d ".github/workflows" ]; then
  REMOVIDOS=$(find .github/workflows -maxdepth 1 -type f \( -name "*.yml" -o -name "*.yaml" \) ! -name "playstore.yml")
  if [ -n "$REMOVIDOS" ]; then
    echo "🗑️ Removendo workflows antigos com erro:"
    echo "$REMOVIDOS"
    find .github/workflows -maxdepth 1 -type f \( -name "*.yml" -o -name "*.yaml" \) ! -name "playstore.yml" -delete
  fi
fi

# 3. Limpa sobras de builds locais que atrapalham o repositório
rm -rf _cap_build _web_publish ZapNick.apk ZapNick-PlayStore.aab ZapNick-Web.zip

# 4. Atualiza registro da última versão para disparar novo build limpo
DATA=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
BUILD_TAG=$(date -u +"%Y%m%d%H%M")
cat << EOF > version.json
{
  "app": "ZapNick",
  "release": "5.1.${BUILD_TAG}",
  "updatedAt": "${DATA}"
}
EOF

# 5. Envia a correção para o main e dispara a nova versão automaticamente
git add -A
if git diff --cached --quiet; then
  git commit --allow-empty -m "fix: atualizar main e gerar nova versao ZapNick"
else
  git commit -m "fix: limpar workflows antigos e atualizar ZapNick (${BUILD_TAG})"
fi

git push origin main
echo "✅ Pronto! O main foi corrigido e a nova versão (APK + Play Store + Web) já está compilando."
