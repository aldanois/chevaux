#!/bin/bash
# Compila la app y deja el paquete para instalar en instalar/.
# Necesita la herramienta oficial de Zepp: npm install -g @zeppos/zeus-cli
set -euo pipefail
cd "$(dirname "$0")/.."

rm -rf dist
zeus build < /dev/null

carpeta=$(mktemp -d)
trap 'rm -rf "$carpeta"' EXIT
unzip -q dist/*.zab -d "$carpeta"

# El mismo paquete con dos nombres, por si Zepp no acepta uno de los dos.
cp "$carpeta"/*.zpk instalar/grok.zpk
cp instalar/grok.zpk instalar/grok.zip
ls -l instalar
