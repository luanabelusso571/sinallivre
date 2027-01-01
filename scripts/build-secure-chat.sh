#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

version='1.12.38'
digest='ecd24924da6c39a4d2bd73ec8855f710306435bb578705976fb8e8c8071e133c'
destination="${1:-secure-chat-dist}"
archive="$(mktemp)"
trap 'rm -f "$archive"' EXIT

if [ -e "$destination" ]; then
  echo "O diretório $destination já existe; escolha um diretório novo." >&2
  exit 1
fi

curl --fail --location --silent --show-error --retry 3 \
  "https://github.com/element-hq/element-web/releases/download/v${version}/element-v${version}.tar.gz" \
  --output "$archive"
printf '%s  %s\n' "$digest" "$archive" | sha256sum --check --status || {
  echo 'A integridade do pacote Element não foi confirmada.' >&2
  exit 1
}
mkdir "$destination"
tar -xzf "$archive" --strip-components=1 -C "$destination"
cp secure-chat/config.json "$destination/config.json"
cp secure-chat/source.html "$destination/source.html"
echo "Chat protegido preparado em $destination."
