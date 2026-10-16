import fs from 'node:fs'
import path from 'node:path'
import { HERE } from './lib.mjs'

const base = JSON.parse(fs.readFileSync(path.join(HERE, 'base-wall.json'), 'utf8'))

const VARIANTS = {
  jug: ['ch1_xs', 'ch2_xs', 'ch3_xs', 'ch4_xs'],
  crimp: ['bh_5x5_01', 'bh_5x5_09', 'bh_5x5_17', 'bh_5x5_25', 'bh_5x5_33', 'bh_5x5_41'],
  sloper: ['rockhold_t1_04', 'rockhold_t2_04', 'rockhold_t2_06', 'rockhold_t3_06'],
  pinch: ['bh_10x5_03', 'bh_10x5_12', 'bh_10x5_21', 'bh_10x5_30'],
  pocket: ['fh1_1', 'fh2_1', 'fh3_1', 'fh4_1'],
}
const VOLS = ['vol_tetra_squat', 'vol_glass_tetra_squat', 'vol_macro_tetra_squat', 'vol_box']
const COLORS = ['#25E712', '#C1121C', '#2874B2', '#E75B12', '#904684']
const WOOD = ['#E3C9A0', '#D2A16E', '#B07F4B', '#6B4A32']
const FINISH = ['plain', 'dualtex', 'wood']

/**
 * A saved-wall document with `count` holds on the default 4x5m wall: 4% volumes
 * across Ply, Fibre and Macro in a band at the top, the rest a grid of the five
 * small types cycling models, finishes plain/dual-tex/wood, every fourth chalked.
 */
export function seed(count) {
  const holds = []
  const vols = count === 0 ? 0 : Math.max(1, Math.round(count * 0.04))
  for (let i = 0; i < vols; i++) {
    const band = Math.floor(i / 4)
    holds.push({ id: `v${i}`, type: 'volume', faceId: base.wall.faces.rootId, u: 50 + (i % 4) * 100, v: 460 - band * 75, size: 10, variant: VOLS[i % 4], color: '#7D7F7D', finish: i % 2 ? 'dualtex' : 'plain', chalk: i % 3 === 0 })
  }
  const small = count - vols
  const top = vols > 4 ? 340 : 410
  const cols = Math.ceil(Math.sqrt(small * (360 / (top - 20))))
  const rows = Math.ceil(small / cols)
  const types = Object.keys(VARIANTS)
  for (let i = 0; i < small; i++) {
    const t = types[i % 5]
    const f = FINISH[i % 3]
    holds.push({
      id: `h${i}`, type: t, faceId: base.wall.faces.rootId,
      u: 20 + ((i % cols) + 0.5) * (360 / cols), v: 20 + (Math.floor(i / cols) + 0.5) * ((top - 20) / rows),
      size: 10, rotation: (i * 37) % 360, variant: VARIANTS[t][i % VARIANTS[t].length],
      color: f === 'wood' ? WOOD[i % 4] : COLORS[i % 5], finish: f, chalk: i % 4 === 0,
    })
  }
  return { ...base, id: `perf${count}`, name: `Perf ${count}`, wall: { ...base.wall, holds } }
}
