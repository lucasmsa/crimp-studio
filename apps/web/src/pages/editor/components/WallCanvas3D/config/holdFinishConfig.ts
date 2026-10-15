import type { HoldFinish } from '@/stores/wallStore'
import type { FinishTextureKind } from '../utils/finishTextures'

/** A textured skin drawn over part of a hold */
export interface SurfaceLayer {
  /** Every triangle, or only the upward-facing grip side */
  part: 'full' | 'grip'
  texture: FinishTextureKind
  /** Takes the hold's colour (grit) or stays white (chalk) */
  tinted: boolean
  /** Below 1 the layer is see-through, and lets the finish under it show */
  opacity: number
}

export interface SurfaceConfig {
  /** Texture on the hold itself, under any layers. Chalk is only ever a layer */
  base: Exclude<FinishTextureKind, 'chalk'> | null
  layers: SurfaceLayer[]
}

const FINISHES: Record<HoldFinish, SurfaceConfig> = {
  plain: { base: null, layers: [] },
  /* Smooth plastic everywhere but the grip side, which gets the grit */
  dualtex: { base: null, layers: [{ part: 'grip', texture: 'grit', tinted: true, opacity: 1 }] },
  wood: { base: 'wood', layers: [] },
}

/* A light haze over the whole hold, and heavier where hands go */
const CHALK: SurfaceLayer[] = [
  { part: 'full', texture: 'chalk', tinted: false, opacity: 0.3 },
  { part: 'grip', texture: 'chalk', tinted: false, opacity: 0.8 },
]

export function getSurfaceConfig(finish: HoldFinish, chalk: boolean): SurfaceConfig {
  const look = FINISHES[finish]
  return chalk ? { ...look, layers: [...look.layers, ...CHALK] } : look
}
