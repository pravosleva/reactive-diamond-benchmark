import fs from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

const svgPath = new URL('./results/last-benchmark.svg', import.meta.url)
const pngPath = new URL('./results/last-benchmark.png', import.meta.url)
const svg = fs.readFileSync(svgPath, 'utf8')
const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 1960 } })
fs.writeFileSync(pngPath, resvg.render().asPng())
console.log('🖼️  PNG диаграмма сохранена в ./results/last-benchmark.png')
