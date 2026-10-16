import type { HoldFinish, HoldType } from '@/stores/wallStore'
import { holdModelVariants } from '@/pages/editor/components/WallCanvas3D/config/holdModelConfig.generated'
import { HOLD_SWATCHES } from '@/pages/editor/config/holdSwatches'
import { TILE_DENSITIES } from '@/pages/editor/utils/holdThumbs'

/** One picture to bake: the file it lands in and the hold it shows */
export interface ThumbShot {
  file: string
  type: HoldType
  variant: string
  color: string
  finish: HoldFinish
  chalk: boolean
}

const swatch = (key: string) => HOLD_SWATCHES.find((entry) => entry.key === key)!.hex

/* Models are pictured in one quiet grey so the card shows shapes, not colours */
const MODEL_COLOR = swatch('grey')

/** Every picture the hold card uses, one model tile per variant; file names match utils/holdThumbs.ts */
export function buildThumbCatalog(): ThumbShot[] {
  return Object.entries(holdModelVariants).flatMap(([type, variants]) =>
    (variants ?? []).map(({ variant }) => ({
      file: `model-${variant}`, type: type as HoldType, variant, color: MODEL_COLOR, finish: 'plain' as const, chalk: false,
    })))
}

/** Every picture is a model tile, baked for 1x to 3x screens */
export function shotDensities(): readonly number[] {
  return TILE_DENSITIES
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
  }
}
