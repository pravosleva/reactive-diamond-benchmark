import fs from 'node:fs'

const SVG_NS = ['http:/', '/www.w3.org', '/2000/svg'].join('')

const resultsDir = new URL('./results/', import.meta.url)
const jsonPath = new URL('./last-benchmark.json', resultsDir)

if (!fs.existsSync(jsonPath)) {
  console.error('❌ Файл ./results/last-benchmark.json не найден.')
  process.exit(1)
}

const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
const rows = data.results
const baselines = data.baselines ?? []

const escapeXml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

const width = 980
const headerHeight = 115
const rowHeight = 56
const footerHeight = 76
const separatorGap = baselines.length > 0 ? 18 : 0
const height =
  headerHeight + (rows.length + baselines.length) * rowHeight + separatorGap + footerHeight

const bestScore = Number(rows.at(0)['Diamond Score (µs)'])
const barMaxWidth = 280
const barStartX = 455

const rowsSvg = rows
  .map((r, idx) => {
    const y = headerHeight + idx * rowHeight
    const isFirst = idx === 0
    const score = Number(r['Diamond Score (µs)'])
    const barWidth = Math.max(8, Math.round((bestScore / Math.max(score, 0.01)) * barMaxWidth))

    const rowBg = idx % 2 === 0 ? '#161b22' : '#0d1117'
    const barColor = isFirst ? '#10b981' : idx < 3 ? '#3b82f6' : '#64748b'
    const rankColor = isFirst ? '#10b981' : '#8b949e'
    const fontWeight = isFirst ? '700' : '500'

    const p95Val = Number(r['Frame p95 (µs)'])
    const p95Color = p95Val <= 40 ? '#38bdf8' : p95Val <= 110 ? '#f59e0b' : '#f87171'

    const titleText = r.Version ? `${ r.Engine } ${ r.Version }` : r.Engine
    const subtitle = `Create: ${ r['Create p50 (µs)'] } µs | Frame p50: ${ r['Frame p50 (µs)'] } µs | p95: `

    return [
      `  <g transform="translate(0, ${ y })">`,
      `    <rect x="20" y="2" width="${ width - 40 }" height="${ rowHeight - 6 }" rx="8" fill="${ rowBg }" />`,
      `    <text x="42" y="34" fill="${ rankColor }" font-family="'DejaVu Sans Mono', 'JetBrains Mono', 'Fira Code', 'Liberation Mono', monospace" font-size="15" font-weight="700">#${ escapeXml(r.Rank) }</text>`,
      `    <text x="80" y="27" fill="#f0f6fc" font-family="'DejaVu Sans', 'Inter', 'Liberation Sans', sans-serif" font-size="14" font-weight="${ fontWeight }">${ escapeXml(titleText) }</text>`,
      `    <text x="80" y="45" fill="#8b949e" font-family="'DejaVu Sans Mono', 'JetBrains Mono', 'Fira Code', 'Liberation Mono', monospace" font-size="11">${ escapeXml(subtitle) }<tspan fill="${ p95Color }">${ p95Val.toFixed(2) } µs</tspan> | Alloc: ${ r['Frame Alloc (B)'] } B</text>`,
      `    <rect x="${ barStartX }" y="21" width="${ barMaxWidth }" height="12" rx="4" fill="#21262d" />`,
      `    <rect x="${ barStartX }" y="21" width="${ barWidth }" height="12" rx="4" fill="${ barColor }" />`,
      `    <text x="${ barStartX + barMaxWidth + 16 }" y="32" fill="#f0f6fc" font-family="'DejaVu Sans Mono', 'JetBrains Mono', 'Fira Code', 'Liberation Mono', monospace" font-size="13" font-weight="700">${ escapeXml(score.toFixed(2)) } µs</text>`,
      `    <text x="${ width - 38 }" y="32" text-anchor="end" fill="${ rankColor }" font-family="'DejaVu Sans Mono', 'JetBrains Mono', 'Fira Code', 'Liberation Mono', monospace" font-size="13" font-weight="700">${ escapeXml(r.Ratio) }</text>`,
      `  </g>`,
    ].join('\n')
  })
  .join('\n')

const baselinesSvg = baselines
  .map((r, idx) => {
    const y = headerHeight + rows.length * rowHeight + separatorGap + idx * rowHeight
    const score = Number(r['Diamond Score (µs)'])
    const barWidth = Math.max(8, Math.round((bestScore / Math.max(score, 0.01)) * barMaxWidth))
    const p95Val = Number(r['Frame p95 (µs)'])
    const ratioText = `${ (score / Math.max(bestScore, 0.01)).toFixed(2) }×`
    const titleText = r.Version ? `${ r.Engine } (${ r.Version })` : r.Engine
    const subtitle = `Create: ${ r['Create p50 (µs)'] } µs | Frame p50: ${ r['Frame p50 (µs)'] } µs | p95: ${ p95Val.toFixed(2) } µs | Alloc: ${ r['Frame Alloc (B)'] } B`

    return [
      `  <g transform="translate(0, ${ y })">`,
      `    <rect x="20" y="2" width="${ width - 40 }" height="${ rowHeight - 6 }" rx="8" fill="#161b22" stroke="#30363d" stroke-dasharray="4,3" stroke-width="1" />`,
      `    <text x="42" y="34" fill="#8b949e" font-family="'DejaVu Sans Mono', monospace" font-size="13" font-weight="700">REF</text>`,
      `    <text x="80" y="27" fill="#c9d1d9" font-family="'DejaVu Sans', sans-serif" font-size="14" font-style="italic">${ escapeXml(titleText) }</text>`,
      `    <text x="80" y="45" fill="#8b949e" font-family="'DejaVu Sans Mono', monospace" font-size="11">${ escapeXml(subtitle) }</text>`,
      `    <rect x="${ barStartX }" y="21" width="${ barMaxWidth }" height="12" rx="4" fill="#21262d" />`,
      `    <rect x="${ barStartX }" y="21" width="${ Math.min(barMaxWidth, barWidth) }" height="12" rx="4" fill="#484f58" />`,
      `    <text x="${ barStartX + barMaxWidth + 16 }" y="32" fill="#c9d1d9" font-family="'DejaVu Sans Mono', monospace" font-size="13" font-weight="700">${ escapeXml(score.toFixed(2)) } µs</text>`,
      `    <text x="${ width - 38 }" y="32" text-anchor="end" fill="#8b949e" font-family="'DejaVu Sans Mono', monospace" font-size="13">${ escapeXml(ratioText) }</text>`,
      `  </g>`,
    ].join('\n')
  })
  .join('\n')


const subtitleHeader = `Node.js ${ data.nodeVersion } (${ data.platform }) | ${ data.cpuModel } | Isolated V8 (--expose-gc)`
const footerLine1 = `Generated: ${ data.timestamp } | Score = 10 × Frame p50 + Frame p95 over ${ data.frameIterations } frames (lower is better)`

const svgContent = [
  `<?xml version="1.0" encoding="UTF-8"?>`,
  `<svg xmlns="${ SVG_NS }" width="${ width }" height="${ height }" viewBox="0 0 ${ width } ${ height }">`,
  `  <rect width="100%" height="100%" rx="14" fill="#0d1117" stroke="#30363d" stroke-width="1.5" />`,
  `  <text x="32" y="44" fill="#f0f6fc" font-family="'DejaVu Sans', 'Inter', 'Liberation Sans', sans-serif" font-size="20" font-weight="700">Reactive Engines Diamond Frame Latency Benchmark (9-Node Graph)</text>`,
  `  <text x="32" y="68" fill="#8b949e" font-family="'DejaVu Sans Mono', 'JetBrains Mono', 'Fira Code', 'Liberation Mono', monospace" font-size="12">${ escapeXml(subtitleHeader) }</text>`,
  `  <text x="32" y="96" fill="#8b949e" font-family="'DejaVu Sans Mono', 'JetBrains Mono', 'Fira Code', 'Liberation Mono', monospace" font-size="11" font-weight="700">RANK  ENGINE &amp; FRAME METRICS</text>`,
  `  <text x="${ barStartX }" y="96" fill="#8b949e" font-family="'DejaVu Sans Mono', 'JetBrains Mono', 'Fira Code', 'Liberation Mono', monospace" font-size="11" font-weight="700">FRAME LATENCY EFFICIENCY (LOWER = BETTER)</text>`,
  `  <text x="${ width - 38 }" y="96" text-anchor="end" fill="#8b949e" font-family="'DejaVu Sans Mono', 'JetBrains Mono', 'Fira Code', 'Liberation Mono', monospace" font-size="11" font-weight="700">SCORE / RATIO</text>`,
  `  <line x1="20" y1="105" x2="${ width - 20 }" y2="105" stroke="#21262d" stroke-width="1" />`,
  rowsSvg,
  baselines.length > 0
    ? `  <line x1="20" y1="${ headerHeight + rows.length * rowHeight + 7 }" x2="${ width - 20 }" y2="${ headerHeight + rows.length * rowHeight + 7 }" stroke="#30363d" stroke-dasharray="4,4" stroke-width="1" />`
    : '',
  baselinesSvg,
  `  <text x="32" y="${ height - 42 }" fill="#6e7681" font-family="'DejaVu Sans Mono', 'JetBrains Mono', 'Fira Code', 'Liberation Mono', monospace" font-size="11">${ escapeXml(footerLine1) }</text>`,
  `  <text x="32" y="${ height - 22 }" fill="#6e7681" font-family="'DejaVu Sans Mono', 'JetBrains Mono', 'Fira Code', 'Liberation Mono', monospace" font-size="11">Frame p95 tail: <tspan fill="#38bdf8">≤40 µs tight</tspan> | <tspan fill="#f59e0b">40–110 µs moderate</tspan> | <tspan fill="#f87171">&gt;110 µs scheduler/GC jitter</tspan></text>`,
  `</svg>`,
].join('\n')

fs.writeFileSync(new URL('./last-benchmark.svg', resultsDir), svgContent)
console.log('Диаграмма ./results/last-benchmark.svg успешно сгенерирована!')
