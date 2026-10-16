// node tools/perf/baseline.mjs --port=4400 --file=tools/perf/baseline.json [--label=main] [--holds=0,30,100,200]
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { args, HERE } from './lib.mjs'
import { runBench } from './bench.mjs'
import { runLoad } from './load.mjs'

const a = args({ port: '4400', label: 'run', holds: '0,30,100,200', file: path.join(HERE, 'baseline.json') })
const commit = execSync('git rev-parse --short HEAD').toString().trim()
const pick = (s) => s && { p50: s.p50, p95: s.p95, longTasks: s.longTasks, drawsPerFrame: s.drawsPerFrame }

const bench = {}
for (const n of a.holds.split(',')) {
  const r = await runBench({ port: a.port, holds: n, label: a.label, out: a.out })
  bench[n] = { readyMs: r.readyMs, idle: pick(r.idle), orbit: pick(r.orbit), dragHold: pick(r.dragHold), boxSelect: pick(r.boxSelect), dragGroup: pick(r.dragGroup), heapMB: r.gl.heapMB }
  console.log(n, JSON.stringify(bench[n]))
}
const load = await runLoad({ port: a.port, runs: 3 })
for (const route of Object.keys(load)) delete load[route].runs

const record = { label: a.label, commit, date: new Date().toISOString().slice(0, 10), viewport: '1440x900', dpr: 2, bench, load }
fs.writeFileSync(path.resolve(a.file), JSON.stringify(record, null, 2) + '\n')
console.log('wrote', a.file)
