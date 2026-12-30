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
paquete=$(ls "$carpeta"/*.zpk)

# Por código QR, Zepp instala solamente paquetes marcados "preview" (desde la 10.8 dice
# "Only preview packages are supported"). "zeus build" los marca para la tienda.
# $1: archivo que queda en instalar/   $2: cuántos segundos dura el código
marcar() {
  local salida="$PWD/instalar/$1"
  cp "$paquete" "$salida"
  for parte in device app-side; do
    rm -rf "$carpeta/parte" && mkdir "$carpeta/parte"
    (
      cd "$carpeta/parte"
      unzip -q -X "$salida" $parte.zip
      unzip -q -X $parte.zip app.json
      sed -i -E "s/\"mode\":\"production\"/\"mode\":\"preview\"/; s/\"expiredTime\":[0-9]+/\"expiredTime\":$2/" app.json
      grep -q '"mode":"preview"' app.json
      zip -q -X $parte.zip app.json
      zip -q -X "$salida" $parte.zip
    )
  done
}

marcar grok.zpk 172800    # 48 horas, lo mismo que pone "zeus preview"
marcar grok.zip 315360000 # 10 años, para que el código alternativo no venza
ls -l instalar
