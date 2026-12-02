#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

echo "======================================================================"
echo "💎 Запуск стенда reactive-diamond-benchmark (Node.js $(node -v))"
echo "======================================================================"

if [ ! -f "$PROJECT_DIR/package.json" ]; then
  cat > "$PROJECT_DIR/package.json" << 'EOF'
{
  "name": "reactive-diamond-benchmark",
  "private": true,
  "type": "module",
  "scripts": {
    "bench": "bash bench.sh",
    "typecheck": "tsc --noEmit -p tsconfig.json"
  }
}
EOF
fi

if [ ! -d "$PROJECT_DIR/node_modules" ] || [[ "${1:-}" == "--update" ]]; then
  echo "[1/4] Установка зависимостей..."
  yarn add --ignore-engines \
    @pravosleva/reactive-engine \
    @vue/reactivity \
    @angular/core \
    rxjs \
    mobx \
    mol_wire_lib \
    @solidjs/signals \
    alien-signals \
    @preact/signals-core \
    @reatom/core \
    effector \
    svelte \
    @zakkster/lite-signal \
    @resvg/resvg-js
  yarn add -D --exact --ignore-engines typescript@5.8.2 @types/node@22.13.10
else
  echo "[1/4] Зависимости в node_modules уже готовы"
fi

if [[ "${1:-}" == "--local" ]]; then
  LOCAL_ENGINE_DIR="$(cd "$PROJECT_DIR/../reactive-engine" && pwd)"
  echo "[2/4] Подключение локальной сборки из $LOCAL_ENGINE_DIR..."
  rm -rf "$PROJECT_DIR/node_modules/@pravosleva/reactive-engine"
  mkdir -p "$PROJECT_DIR/node_modules/@pravosleva/reactive-engine"
  cp -R "$LOCAL_ENGINE_DIR/dist" "$PROJECT_DIR/node_modules/@pravosleva/reactive-engine/"
  cp "$LOCAL_ENGINE_DIR/package.json" "$PROJECT_DIR/node_modules/@pravosleva/reactive-engine/"
else
  echo "[2/4] Используются пакеты из node_modules (для локальной сборки: bash bench.sh --local)"
fi

if [ -f "$PROJECT_DIR/node_modules/.bin/tsc" ]; then
  echo "[3/4] Проверка типов TypeScript (tsc --noEmit)..."
  "$PROJECT_DIR/node_modules/.bin/tsc" --noEmit -p "$PROJECT_DIR/tsconfig.json"
fi

echo "[4/4] Замер кадровой латентности в изолированных процессах V8..."
node --expose-gc --conditions=browser "$PROJECT_DIR/run.ts"

node "$PROJECT_DIR/generate-svg.mjs"
node "$PROJECT_DIR/generate-png.mjs"
node "$PROJECT_DIR/update-readme.mjs"

echo "======================================================================"
echo "✅ Готово! Отчёты обновлены в ./results/ и README.md"
echo "======================================================================"
