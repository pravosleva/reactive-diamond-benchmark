import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { AbstractService, ReactiveEngine } from '@pravosleva/reactive-engine'

interface RawDiamondMetrics {
  Engine: string
  'Create p50 (µs)': number
  'Frame p50 (µs)': number
  'Frame p95 (µs)': number
  'Frame Alloc (B)': number
  'Diamond Score (µs)': number
  Version?: string
}

interface RankedDiamondMetrics extends RawDiamondMetrics {
  Rank: number
  Ratio: string
}

type UpdateLeaf = (value: number) => void
type SetupDiamond = (listener: (computedValue: number) => void) => Promise<UpdateLeaf>

interface EngineDefinition {
  id: string
  pkg: string
  name: string
  setup: SetupDiamond
}

function getPackageVersion(pkgName: string): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'node_modules', pkgName, 'package.json')
    const raw = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string }
    return raw.version ? `v${raw.version}` : 'unknown'
  } catch {
    return 'unknown'
  }
}

function quantile(values: readonly number[], q: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const pos = (sorted.length - 1) * q
  const base = Math.floor(pos)
  const rest = pos - base
  const next = sorted[base + 1]
  return next !== undefined ? sorted[base] + rest * (next - sorted[base]) : sorted[base]
}

function forceGc(): void {
  if (typeof global.gc === 'function') {
    global.gc()
    global.gc()
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const ENGINES: readonly EngineDefinition[] = [
  {
    id: 'reactive-engine',
    pkg: '@pravosleva/reactive-engine',
    name: '@pravosleva/reactive-engine',
    setup: async (listener) => {
      const engine = new ReactiveEngine()
      const entry = engine.signal(0)
      const a = engine.computed(() => entry.value)
      const b = engine.computed(() => a.value + 1)
      const c = engine.computed(() => a.value + 1)
      const d = engine.computed(() => b.value + c.value)
      const e = engine.computed(() => d.value + 1)
      const f = engine.computed(() => d.value + e.value)
      const g = engine.computed(() => d.value + e.value)
      const h = engine.computed(() => f.value + g.value)
      engine.effect(() => listener(h.value))
      return (i) => {
        entry.value = i
      }
    },
  },
    {
    id: 'lite-signal',
    pkg: '@zakkster/lite-signal',
    name: 'lite-signal (@zakkster/lite-signal)',
    setup: async (listener) => {
      const { createRegistry } = await import('@zakkster/lite-signal')
      const r = createRegistry({ maxNodes: 64, maxLinks: 128 })
      const entry = r.signal(0)
      const a = r.computed(() => entry())
      const b = r.computed(() => a() + 1)
      const c = r.computed(() => a() + 1)
      const d = r.computed(() => b() + c())
      const e = r.computed(() => d() + 1)
      const f = r.computed(() => d() + e())
      const g = r.computed(() => d() + e())
      const h = r.computed(() => f() + g())
      r.effect(() => listener(h()))
      return (i) => {
        entry.set(i)
      }
    },
  },
  {
    id: 'vue',
    pkg: '@vue/reactivity',
    name: '@vue/reactivity',
    setup: async (listener) => {
      const { ref, computed, effect } = await import('@vue/reactivity')
      const entry = ref(0)
      const a = computed(() => entry.value)
      const b = computed(() => a.value + 1)
      const c = computed(() => a.value + 1)
      const d = computed(() => b.value + c.value)
      const e = computed(() => d.value + 1)
      const f = computed(() => d.value + e.value)
      const g = computed(() => d.value + e.value)
      const h = computed(() => f.value + g.value)
      effect(() => listener(h.value))
      return (i) => {
        entry.value = i
      }
    },
  },
  {
    id: 'angular',
    pkg: '@angular/core',
    name: '@angular/core (Signals)',
    setup: async (listener) => {
      const { signal, computed } = await import('@angular/core')
      const entry = signal(0)
      const a = computed(() => entry())
      const b = computed(() => a() + 1)
      const c = computed(() => a() + 1)
      const d = computed(() => b() + c())
      const e = computed(() => d() + 1)
      const f = computed(() => d() + e())
      const g = computed(() => d() + e())
      const h = computed(() => f() + g())
      listener(h())
      return (i) => {
        entry.set(i)
        listener(h())
      }
    },
  },
  {
    id: 'mobx',
    pkg: 'mobx',
    name: 'MobX',
    setup: async (listener) => {
      const mobxPkg = await import('mobx')
      const mobx = (mobxPkg.default ?? mobxPkg) as typeof mobxPkg
      const { makeAutoObservable, autorun, configure } = mobx
      configure({ enforceActions: 'never' })
      const proxy = makeAutoObservable({
        entry: 0,
        get a() {
          return this.entry
        },
        get b() {
          return this.a + 1
        },
        get c() {
          return this.a + 1
        },
        get d() {
          return this.b + this.c
        },
        get e() {
          return this.d + 1
        },
        get f() {
          return this.d + this.e
        },
        get g() {
          return this.d + this.e
        },
        get h() {
          return this.f + this.g
        },
      })
      autorun(() => listener(proxy.h))
      return (i) => {
        proxy.entry = i
      }
    },
  },
  {
    id: 'mol',
    pkg: 'mol_wire_lib',
    name: '$mol ($mol_wire_solo)',
    setup: async (listener) => {
      const molPkg = await import('mol_wire_lib')
      const mol = (molPkg.default ?? molPkg) as { $mol_wire_solo: any }
      const Solo = mol.$mol_wire_solo
      const mem = (proto: object, key: string) => {
        const desc = Object.getOwnPropertyDescriptor(proto, key)!
        Object.defineProperty(proto, key, Solo(proto, key, desc))
      }

      class DiamondGraph {
        entry(next = 0) {
          return next
        }
        a() {
          return this.entry()
        }
        b() {
          return this.a() + 1
        }
        c() {
          return this.a() + 1
        }
        d() {
          return this.b() + this.c()
        }
        e() {
          return this.d() + 1
        }
        f() {
          return this.d() + this.e()
        }
        g() {
          return this.d() + this.e()
        }
        h() {
          return this.f() + this.g()
        }
      }
      for (const k of ['entry', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
        mem(DiamondGraph.prototype, k)
      }

      const graph = new DiamondGraph()
      listener(graph.h())

      return (i) => {
        graph.entry(i)
        listener(graph.h())
      }
    },
  },
  // {
  //   id: 'mol',
  //   pkg: 'mol_wire_lib',
  //   name: '$mol ($mol_wire_atom)',
  //   setup: async (listener) => {
  //     const molPkg = await import('mol_wire_lib')
  //     const mol = (molPkg.default ?? molPkg) as { $mol_wire_atom: any }
  //     const Atom = mol.$mol_wire_atom
  //     const entry = new Atom('entry', (next: number = 0) => next)
  //     const a = new Atom('mA', () => entry.sync())
  //     const b = new Atom('mB', () => a.sync() + 1)
  //     const c = new Atom('mC', () => a.sync() + 1)
  //     const d = new Atom('mD', () => b.sync() + c.sync())
  //     const e = new Atom('mE', () => d.sync() + 1)
  //     const f = new Atom('mF', () => d.sync() + e.sync())
  //     const g = new Atom('mG', () => d.sync() + e.sync())
  //     const h = new Atom('mH', () => f.sync() + g.sync())
  //     listener(h.sync())
  //     return (i) => {
  //       entry.put(i)
  //       listener(h.sync())
  //     }
  //   },
  // },
  {
    id: 'solid2',
    pkg: '@solidjs/signals',
    name: 'SolidJS 2 (@solidjs/signals)',
    setup: async (listener) => {
      const { createSignal, createMemo, createEffect, createRoot, flush } =
        await import('@solidjs/signals')
      let setEntry!: (v: number) => number
      createRoot(() => {
        const [entry, update] = createSignal(0)
        setEntry = update
        const a = createMemo(() => entry())
        const b = createMemo(() => a() + 1)
        const c = createMemo(() => a() + 1)
        const d = createMemo(() => b() + c())
        const e = createMemo(() => d() + 1)
        const f = createMemo(() => d() + e())
        const g = createMemo(() => d() + e())
        const h = createMemo(() => f() + g())
        createEffect(
          () => h(),
          (v) => listener(v)
        )
      })
      flush()
      return (i) => {
        setEntry(i)
        flush()
      }
    },
  },
  {
    id: 'alien',
    pkg: 'alien-signals',
    name: 'alien-signals',
    setup: async (listener) => {
      const { signal, computed, effect } = await import('alien-signals')
      const entry = signal(0)
      const a = computed(() => entry())
      const b = computed(() => a() + 1)
      const c = computed(() => a() + 1)
      const d = computed(() => b() + c())
      const e = computed(() => d() + 1)
      const f = computed(() => d() + e())
      const g = computed(() => d() + e())
      const h = computed(() => f() + g())
      effect(() => listener(h()))
      return (i) => entry(i)
    },
  },
  {
    id: 'preact',
    pkg: '@preact/signals-core',
    name: '@preact/signals-core',
    setup: async (listener) => {
      const { signal, computed, effect } = await import('@preact/signals-core')
      const entry = signal(0)
      const a = computed(() => entry.value)
      const b = computed(() => a.value + 1)
      const c = computed(() => a.value + 1)
      const d = computed(() => b.value + c.value)
      const e = computed(() => d.value + 1)
      const f = computed(() => d.value + e.value)
      const g = computed(() => d.value + e.value)
      const h = computed(() => f.value + g.value)
      effect(() => listener(h.value))
      return (i) => {
        entry.value = i
      }
    },
  },
  {
    id: 'reatom',
    pkg: '@reatom/core',
    name: 'Reatom (@reatom/core)',
    setup: async (listener) => {
      const { atom, computed, notify } = await import('@reatom/core')
      const entry = atom(0, '')
      const a = computed(() => entry(), '')
      const b = computed(() => a() + 1, '')
      const c = computed(() => a() + 1, '')
      const d = computed(() => b() + c(), '')
      const e = computed(() => d() + 1, '')
      const f = computed(() => d() + e(), '')
      const g = computed(() => d() + e(), '')
      const h = computed(() => f() + g(), '')
      h.subscribe(listener)
      return (v) => {
        entry.set(v)
        notify()
      }
    },
  },
  {
    id: 'effector',
    pkg: 'effector',
    name: 'Effector',
    setup: async (listener) => {
      const { createEvent, createStore, combine } = await import('effector')
      const entry = createEvent<number>()
      const a = createStore(0).on(entry, (_, v) => v)
      const b = a.map((v) => v + 1)
      const c = a.map((v) => v + 1)
      const d = combine(b, c, (bv, cv) => bv + cv)
      const e = d.map((v) => v + 1)
      const f = combine(d, e, (dv, ev) => dv + ev)
      const g = combine(d, e, (dv, ev) => dv + ev)
      const h = combine(f, g, (fv, gv) => fv + gv)
      h.subscribe(listener)
      return (i) => entry(i)
    },
  },
  {
    id: 'svelte5',
    pkg: 'svelte',
    name: 'Svelte 5 (Runes)',
    setup: async (listener) => {
      const { flushSync } = await import('svelte')
      const svelteClient = await import('svelte/internal/client')
      const { state, derived, effect, effect_root, get, set } = svelteClient
      const entry = state(0)
      effect_root(() => {
        const a = derived(() => get(entry))
        const b = derived(() => get(a) + 1)
        const c = derived(() => get(a) + 1)
        const d = derived(() => get(b) + get(c))
        const e = derived(() => get(d) + 1)
        const f = derived(() => get(d) + get(e))
        const g = derived(() => get(d) + get(e))
        const h = derived(() => get(f) + get(g))
        effect(() => {
          listener(get(h))
        })
      })
      flushSync()
      return (i) => {
        set(entry, i)
        flushSync()
      }
    },
  },
]

const BASELINES: readonly EngineDefinition[] = [
  {
    id: 'baseline-naive',
    pkg: 'node',
    name: 'Baseline: Naive (full recalc)',
    setup: async (listener) => {
      let entry = 0
      const a = () => entry
      const b = () => a() + 1
      const c = () => a() + 1
      const d = () => b() + c()
      const e = () => d() + 1
      const f = () => d() + e()
      const g = () => d() + e()
      const h = () => f() + g()
      listener(h())
      return (i) => {
        entry = i
        listener(h())
      }
    },
  },
  {
    id: 'baseline-manual',
    pkg: 'node',
    name: 'Baseline: Manual (ideal order)',
    setup: async (listener) => {
      let entry = 0
      let vA = 0
      let vB = 1
      let vC = 1
      let vD = 2
      let vE = 3
      let vF = 5
      let vG = 5
      let vH = 10
      listener(vH)
      return (i) => {
        if (i === entry) return
        entry = i
        const nA = entry
        if (nA !== vA) {
          vA = nA
          vB = vA + 1
          vC = vA + 1
          const nD = vB + vC
          if (nD !== vD) {
            vD = nD
            vE = vD + 1
            vF = vD + vE
            vG = vD + vE
            const nH = vF + vG
            if (nH !== vH) {
              vH = nH
              listener(vH)
            }
          }
        }
      }
    },
  },
]

async function measureDiamond(entry: EngineDefinition): Promise<RawDiamondMetrics> {
  const ref = { value: 0 }
  const creationTimesUs: number[] = []
  let update!: UpdateLeaf
  // 1. Замер скорости создания и связывания графа (10 попыток, медиана p50)
  for (let c = 0; c < 10; c++) {
    const t0 = performance.now()
    update = await entry.setup((v) => {
      ref.value = v
    })
    const dtUs = (performance.now() - t0) * 1000
    creationTimesUs.push(dtUs)
    update(-1)
    assert.equal(
      ref.value,
      2,
      `[${entry.name}] Неверное начальное значение h(-1) = ${ref.value}`
    )
  }
  // 2. Прогрев JIT (300 кадров)
  for (let w = 0; w < 300; w++) {
    const input = w % 2
    update(input)
    assert.equal(ref.value, 8 * input + 10)
  }
  // 3. Покадровый замер (1 000 кадров с возвратом в event loop между кадрами)
  const FRAME_ITERS = 1000
  const frameDurationsUs: number[] = []
  const frameMemDeltas: number[] = []
  for (let i = 0; i < FRAME_ITERS; i++) {
    const input = i % 2
    forceGc()
    const memBefore = process.memoryUsage().heapUsed
    const t0 = performance.now()
    update(input)
    const dtUs = (performance.now() - t0) * 1000
    const memAfter = process.memoryUsage().heapUsed
    assert.equal(
      ref.value,
      8 * input + 10,
      `[${entry.name}] Ошибка вычисления на кадре ${i}`
    )
    frameDurationsUs.push(dtUs)
    frameMemDeltas.push(Math.max(0, memAfter - memBefore))
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  const createP50 = quantile(creationTimesUs, 0.5)
  const frameP50 = quantile(frameDurationsUs, 0.5)
  const frameP95 = quantile(frameDurationsUs, 0.95)
  const frameAlloc = quantile(frameMemDeltas, 0.5)
  // Композитный индекс латентности: 10 кадров p50 + 1 хвост p95
  const diamondScore = frameP50 * 10 + frameP95
  return {
    Engine: entry.name,
    'Create p50 (µs)': Number(createP50.toFixed(2)),
    'Frame p50 (µs)': Number(frameP50.toFixed(2)),
    'Frame p95 (µs)': Number(frameP95.toFixed(2)),
    'Frame Alloc (B)': Number(frameAlloc.toFixed(1)),
    'Diamond Score (µs)': Number(diamondScore.toFixed(2)),
  }
}

const onlyArg = process.argv.find((a) => a.startsWith('--only='))

if (onlyArg) {
  // const targetId = onlyArg.slice('--only='.length)
  // const entry = ENGINES.find((e) => e.id === targetId)
  // if (!entry) {
  //   process.stderr.write(`Unknown engine id: ${targetId}\n`)
  //   process.exit(1)
  // }
  // try {
  //   const result = await measureDiamond(entry)
  //   result.Version = getPackageVersion(entry.pkg)
  //   process.stdout.write(`__RESULT__:${JSON.stringify(result)}\n`)
  //   process.exit(0)
  // } catch (err) {
  //   process.stderr.write(`${(err as Error).message}\n`)
  //   process.exit(1)
  // }

  const targetId = onlyArg.slice('--only='.length)
  const entry = [...ENGINES, ...BASELINES].find((e) => e.id === targetId)
  if (!entry) {
    process.stderr.write(`Unknown engine id: ${targetId}\n`)
    process.exit(1)
  }
  try {
    const result = await measureDiamond(entry)
    result.Version = entry.pkg === 'node' ? 'native JS' : getPackageVersion(entry.pkg)
    process.stdout.write(`__RESULT__:${JSON.stringify(result)}\n`)
    process.exit(0)
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\n`)
    process.exit(1)
  }
} else {
  const scriptPath = fileURLToPath(import.meta.url)
  const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
  const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
  const isTTY = Boolean(process.stdout.isTTY)

  class DiamondBenchmarkOrchestratorService extends AbstractService {
    public rawResults = this.engine.signal<RawDiamondMetrics[]>([], 'diamond:rawResults')

    public processedCount = this.engine.signal(0, 'diamond:processedCount')

    public baselineResults = this.engine.signal<RawDiamondMetrics[]>(
      [],
      'diamond:baselineResults'
    )

    public baselinesFinished = this.engine.signal(false, 'diamond:baselinesFinished')

    public rankedResults = this.engine.computed<RankedDiamondMetrics[]>(() => {
      const list = [...this.rawResults.value]
      if (list.length === 0) return []
      list.sort((a, b) => a['Diamond Score (µs)'] - b['Diamond Score (µs)'])
      const best = list[0]['Diamond Score (µs)']
      return list.map((row, idx) => ({
        Rank: idx + 1,
        ...row,
        Ratio: `${(row['Diamond Score (µs)'] / Math.max(best, 0.01)).toFixed(2)}×`,
      }))
    }, 'diamond:rankedResults')

    public reportData = this.engine.computed(
      () => ({
        timestamp: new Date().toISOString(),
        nodeVersion: process.version,
        platform: `${os.platform()} ${os.arch()}`,
        cpuModel: os.cpus().at(0)?.model?.trim() || 'Unknown CPU',
        creationTries: 10,
        frameIterations: 1000,
        isolatedProcesses: true,
        results: this.rankedResults.value,
        baselines: this.baselineResults.value,
      }),
      'diamond:reportData'
    )

    private runWorker(
      engine: EngineDefinition,
      index: number,
      total: number
    ): Promise<RawDiamondMetrics | null> {
      return new Promise((resolve) => {
        const prefix = `   [${index + 1}/${total}] ${engine.name}`
        const startedAt = performance.now()
        let frameIdx = 0
        let timer: NodeJS.Timeout | null = null
        if (isTTY) {
          timer = setInterval(() => {
            const sec = ((performance.now() - startedAt) / 1000).toFixed(1)
            const frame = FRAMES[frameIdx++ % FRAMES.length]
            process.stdout.write(`\r\x1b[K${prefix} ${frame} (${sec}s)`)
          }, 80)
        } else {
          process.stdout.write(`${prefix}... `)
        }
        execFile(
          process.execPath,
          ['--expose-gc', '--conditions=browser', scriptPath, `--only=${engine.id}`],
          { encoding: 'utf8' },
          (err, stdout, stderr) => {
            if (timer) clearInterval(timer)
            if (isTTY) process.stdout.write('\r\x1b[K')
            if (err) {
              console.log(
                `${prefix} ⛔ пропущен (${stderr?.toString().trim() || err.message})`
              )
              resolve(null)
              return
            }
            const marker = stdout
              .split('\n')
              .find((line) => line.startsWith('__RESULT__:'))
            if (!marker) {
              console.log(`${prefix} ⛔ пропущен (нет вывода)`)
              resolve(null)
              return
            }
            const parsed = JSON.parse(
              marker.slice('__RESULT__:'.length)
            ) as RawDiamondMetrics
            console.log(
              `${prefix} ✔ (Create p50: ${parsed['Create p50 (µs)']} µs | Frame p50: ${parsed['Frame p50 (µs)']} µs | p95: ${parsed['Frame p95 (µs)']} µs | Alloc: ${parsed['Frame Alloc (B)']} B)`
            )
            resolve(parsed)
          }
        )
      })
    }

    public async startAll(engines: readonly EngineDefinition[]): Promise<void> {
      const collectedBaselines: RawDiamondMetrics[] = []
      for (let b = 0; b < BASELINES.length; b++) {
        await sleep(300)
        const res = await this.runWorker(BASELINES[b], b, BASELINES.length)
        if (res) collectedBaselines.push(res)
      }
      this.engine.batch(() => {
        this.baselineResults.value = collectedBaselines
        this.baselinesFinished.value = true
      })

      if (engines.length > 0) {
        // Холостой прогрев загрузчика Node.js и дискового кэша ОС перед первым замером
        // Чтобы первый участник не платил за холодный кэш ОС/Node
        await this.runWorker(engines[0], -1, engines.length)
      }

      for (let i = 0; i < engines.length; i++) {
        await sleep(300)
        const res = await this.runWorker(engines[i], i, engines.length)
        this.engine.batch(() => {
          if (res) this.rawResults.value = [...this.rawResults.value, res]
          this.processedCount.value = i + 1
        })
      }
    }
  }

  const orchestratorEngine = new ReactiveEngine()

  const orchestrator = orchestratorEngine.inject(DiamondBenchmarkOrchestratorService)

  void orchestrator.startAll(ENGINES)

  await orchestratorEngine.when(
    () =>
      orchestrator.processedCount.value === ENGINES.length &&
      orchestrator.baselinesFinished.value
  )

  console.log(
    '\n💎 Покадровая латентность ромбовидного графа (9 узлов, 1 000 кадров, изолированные V8):\n'
  )
  console.table(orchestrator.rankedResults.value)

  const resultsDir = new URL('./results/', import.meta.url)
  fs.mkdirSync(resultsDir, { recursive: true })
  fs.writeFileSync(
    new URL('./last-benchmark.json', resultsDir),
    JSON.stringify(orchestrator.reportData.value, null, 2)
  )
  orchestratorEngine.destroy()
  process.exit(0)
}
