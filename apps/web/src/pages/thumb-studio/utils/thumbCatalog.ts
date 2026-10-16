import type { HoldFinish, HoldType } from '@/stores/wallStore'
import { HOLD_FINISHES } from '@/stores/wallStore'
import { holdModelVariants } from '@/pages/editor/components/WallCanvas3D/config/holdModelConfig.generated'
import { HOLD_SWATCHES, WOOD_SWATCHES } from '@/pages/editor/config/holdSwatches'
import { VOLUME_FAMILIES, volumeVariant } from '@/pages/editor/config/volumeFamilies'
import type { ThumbFrame } from './thumbFraming'
import { TILE_DENSITIES } from '@/pages/editor/utils/holdThumbs'

/** One picture to bake: the file it lands in and the hold it shows */
export interface ThumbShot {
  file: string
  type: HoldType
  variant: string
  color: string
  finish: HoldFinish
  chalk: boolean
  frame: ThumbFrame
}

const swatch = (key: string) => [...HOLD_SWATCHES, ...WOOD_SWATCHES].find((entry) => entry.key === key)!.hex

/* Models are pictured in one quiet grey so the card shows shapes, not colours */
const MODEL_COLOR = swatch('grey')
/* Finishes on a jug: its big rounded top shows grit and chalk best */
const FINISH_HOLD = { type: 'jug' as const, variant: 'ch1_xs' }

/** Every picture the hold card uses; file names match utils/holdThumbs.ts */
export function buildThumbCatalog(): ThumbShot[] {
  const models = Object.entries(holdModelVariants).flatMap(([type, variants]) =>
    (variants ?? []).map(({ variant }) => ({
      file: `model-${variant}`, type: type as HoldType, variant, color: MODEL_COLOR, finish: 'plain' as const, chalk: false, frame: 'tile' as const,
    })))
  const finishes = HOLD_FINISHES.map((finish) => ({
    file: `finish-${finish}`, ...FINISH_HOLD, color: swatch(finish === 'wood' ? 'beech' : 'blue'), finish, chalk: false, frame: 'surface' as const,
  }))
  const chalk = { file: 'chalk', ...FINISH_HOLD, color: swatch('blue'), finish: 'plain' as const, chalk: true, frame: 'surface' as const }
  const families = VOLUME_FAMILIES.map((family) => ({
    file: `family-${family}`, type: 'volume' as const, variant: volumeVariant(family, 'box'), color: MODEL_COLOR, finish: 'plain' as const, chalk: false, frame: 'tight' as const,
  }))
  return [...models, ...finishes, chalk, ...families]
}

/** Model tiles are baked for 1x to 3x screens; texture dots once */
export function shotDensities(shot: ThumbShot): readonly number[] {
  return shot.frame === 'tile' ? TILE_DENSITIES : [1]
}

/** A shot as the studio page's query string, and back */
export function shotToQuery(shot: ThumbShot): string {
  return new URLSearchParams({ ...shot, chalk: String(shot.chalk) }).toString()
}

export function shotFromQuery(search: string): ThumbShot | null {
  const params = new URLSearchParams(search)
  const type = params.get('type') as HoldType | null
  const variant = params.get('variant')
  if (!type || !variant) return null
  return {
    file: params.get('file') ?? `model-${variant}`,
    type,
    variant,
    color: params.get('color') ?? MODEL_COLOR,
    finish: (params.get('finish') as HoldFinish | null) ?? 'plain',
    chalk: params.get('chalk') === 'true',
    frame: (params.get('frame') as ThumbFrame | null) ?? 'tile',
  }
}
