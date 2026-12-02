import fs from 'node:fs'

const jsonPath = new URL('./results/last-benchmark.json', import.meta.url)
const readmePath = new URL('./README.md', import.meta.url)
const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
const rows = data.results

const tableHeader = [
  '| Rank | Engine | Create p50 (µs) | Frame p50 (µs) | Frame p95 (µs) | Frame Alloc (B) | Diamond Score (µs) | Ratio |',
  '| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: |',
].join('\n')

const tableRows = rows
  .map((r) => {
    const label = r.Version ? `${ r.Engine } \`${ r.Version }\`` : r.Engine
    const name = r.Rank === 1 ? `**${ label }**` : label
    return `| **${ r.Rank }** | ${ name } | \`${ r['Create p50 (µs)'] }\` | \`${ r['Frame p50 (µs)'] }\` | \`${ r['Frame p95 (µs)'] }\` | \`${ r['Frame Alloc (B)'] }\` | \`${ r['Diamond Score (µs)'] }\` | \`${ r.Ratio }\` |`
  })
  .join('\n')

const bestScore = Number(rows.at(0)['Diamond Score (µs)'])
const baselineRows = (data.baselines ?? [])
  .map((b) => {
    const label = b.Version ? `_${ b.Engine }_ \`${ b.Version }\`` : `_${ b.Engine }_`
    const ratio = `${ (Number(b['Diamond Score (µs)']) / Math.max(bestScore, 0.01)).toFixed(2) }×`
    return `| \`REF\` | ${ label } | \`${ b['Create p50 (µs)'] }\` | \`${ b['Frame p50 (µs)'] }\` | \`${ b['Frame p95 (µs)'] }\` | \`${ b['Frame Alloc (B)'] }\` | \`${ b['Diamond Score (µs)'] }\` | \`${ ratio }\` |`
  })
  .join('\n')

const shortLabel = (name) =>
  name
    .replace('@pravosleva/reactive-engine', 'r-engine')
    .replace('lite-signal (@zakkster/lite-signal)', 'lite-signal')
    .replace('@angular/core (Signals)', 'Angular')
    .replace('@vue/reactivity', 'Vue')
    .replace('$mol ($mol_wire_atom)', '$mol')
    .replace('SolidJS 2 (@solidjs/signals)', 'Solid 2')
    .replace('@preact/signals-core', 'Preact')
    .replace('Reatom (@reatom/core)', 'Reatom')
    .replace('Svelte 5 (Runes)', 'Svelte 5')
    .replace('alien-signals', 'alien')

const matrixHeader = [
  `| Движок \\ Соперник | ${ rows.map((r) => `**${ shortLabel(r.Engine) }**`).join(' | ') } |`,
  `| :--- | ${ rows.map(() => ':---:').join(' | ') } |`,
].join('\n')

const matrixRows = rows
  .map((rowA) => {
    const scoreA = Number(rowA['Diamond Score (µs)'])
    const cells = rows.map((rowB) => {
      if (rowA.Engine === rowB.Engine) return '`1.00×`'
      const scoreB = Number(rowB['Diamond Score (µs)'])
      const ratio = scoreA / Math.max(scoreB, 0.01)
      const fmt = `${ ratio.toFixed(2) }×`
      return ratio < 1 ? `**\`${ fmt }\`**` : `\`${ fmt }\``
    })
    return `| **${ shortLabel(rowA.Engine) }** | ${ cells.join(' | ') } |`
  })
  .join('\n')

const asciiDiagram = [
  '```text',
  '================================================================================',
  'ТОПОЛОГИЯ РОМБОВИДНОГО ГРАФА (9 УЗЛОВ, ПО МОТИВАМ REATOM bench_computed.ts)',
  '================================================================================',
  '',
  '                     ┌──→ B(a + 1) ──┐',
  '  S(entry) ──→ A(e) ─┤               ├──→ D(b + c) ─┬──→ E(d + 1) ──┐',
  '                     └──→ C(a + 1) ──┘              │                 │',
  '                                                    ├──→ F(d + e) ──┼──→ H(f + g) ──→ Listener',
  '                                                    └──→ G(d + e) ──┘',
  '',
  '  Формула проверки: H(i) = 8 * input + 10 (при i = 0 -> 10, при i = 1 -> 14)',
  '================================================================================',
  '```',
].join('\n')

const markdown = `# reactive-diamond-benchmark

Воспроизводимый бенчмарк **покадровой латентности** и **скорости создания** классического 9-узлового ромбовидного графа (по методике [\`bench_computed.ts\` из репозитория Reatom](https://github.com/reatom/reatom/blob/v1001/packages/core/bench/bench_computed.ts)) для **${ rows.length } реактивных движков** в изолированных процессах Node.js (\`--expose-gc\`).

![Reactive Engines Diamond Benchmark](./results/last-benchmark.png)

## 1. Результаты последнего прогона

* **Дата замера:** \`${ data.timestamp }\`
* **Среда выполнения:** Node.js \`${ data.nodeVersion }\` (\`${ data.platform }\`), \`${ data.cpuModel }\`
* **Масштаб:** \`${ data.creationTries }\` построений графа | \`${ data.frameIterations.toLocaleString('ru-RU') }\` покадровых обновлений с паузой \`setTimeout(0)\` между кадрами

${ tableHeader }
${ tableRows }

${ baselineRows }

### Попарная матрица коэффициентов (\`Diamond Score\` строки / столбца)

Показывает, во сколько раз время кадра движка из **строки** быстрее (**жирный шрифт**, \`< 1.00×\`) или медленнее (\`> 1.00×\`) каждого из остальных участников:

${ matrixHeader }
${ matrixRows }

## 2. Суть теста и отличие от батч-бенчмарков

${ asciiDiagram }

В отличие от батч-бенчмарков, где 5 000 обновлений прогоняются в плотном синхронном цикле \`for\`, здесь моделируется **реальный покадровый цикл UI**:
1. **\`Create p50 (µs)\`** — медианное время создания всех 9 узлов графа и регистрации финального подписчика.
2. **\`Frame p50 (µs)\` и \`Frame p95 (µs)\`** — обычное (медианное) время и «длинный хвост» задержек на один кадр обновления. После каждого шага (\`entry = i % 2\`) мы проверяем корректность итогового значения (\`H === 8 * input + 10\`) и возвращаем управление в цикл событий (\`await setTimeout(0)\`), чтобы имитировать паузы между реальными кадрами интерфейса.
3. **\`Frame Alloc (B)\`** — медианная дельта кучи V8 на один одиночный кадр.
4. **\`Diamond Score (µs)\`** — композитный индекс (\`10 × Frame p50 + Frame p95\`), учитывающий как типичную скорость кадра, так и редкие выбросы латентности (меньше — лучше).
`

fs.writeFileSync(readmePath, markdown)
console.log('📝 README.md успешно обновлён!')
