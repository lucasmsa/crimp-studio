import type { Hold } from '@/stores/wallStore'
import { useWallStore } from '@/stores/wallStore'
import { sharedHoldType } from '@/stores/utils/sharedHoldType'
import { getFamilyModelPaths, getFamilyVariants } from '../../WallCanvas3D/utils/holdModels'
import { usePreloadModels } from '../../../hooks/usePreloadModels'
import { VOLUME_FAMILIES, volumeFamilyOf, type VolumeFamily } from '../../../config/volumeFamilies'
import { formatVariantLabel } from '../../../utils/variantLabel'
import { modelThumbSrcSet, modelThumbUrl } from '../../../utils/holdThumbs'
import { FAMILY_GLYPHS, type GlyphLayer } from '../../../config/holdGlyphs'
import { rollFits, variantChangeFits } from '../../ToolRail/utils/holdChangeFits'

export interface FamilyOption {
  family: VolumeFamily
  glyph: GlyphLayer[]
  active: boolean
}

export interface ModelOption {
  variant: string
  label: string
  thumb: string
  /** The same picture at 1x, 2x and 3x, so the tile stays sharp on any screen */
  thumbSrcSet: string
  active: boolean
  /** The wall cannot take this model where the selected holds sit */
  unavailable: boolean
}

/**
 * The selected holds' model, on the hold card. A pick changes every selected
 * hold and arms the next placement from the same click (ADR-008), so the hold
 * you just placed is how you choose what the next tap places. A group changes
 * all together or not at all, so a model is greyed out when any member has no
 * room for it. Models belong to a type, so a group of mixed types gets no
 * model row until a type click on the rail makes them one.
 */
/* Fibre and Macro are not fetched with the editor; they start loading as soon as
   a volume's card offers them, so a family pick does not leave the hold blank */
const LATER_FAMILY_MODELS = [...getFamilyModelPaths('fibreglass'), ...getFamilyModelPaths('macro')]

export function useHoldModelOptions(holds: Hold[]) {
  const wall = useWallStore((state) => state.wall)
  const variantByType = useWallStore((state) => state.variantByType)
  const volumeFamily = useWallStore((state) => state.volumeFamily)
  const setSelectedVariant = useWallStore((state) => state.setSelectedVariant)
  const setHoldsVariant = useWallStore((state) => state.setHoldsVariant)
  const rollHoldsVariant = useWallStore((state) => state.rollHoldsVariant)
  const setVolumeFamily = useWallStore((state) => state.setVolumeFamily)
  const setHoldsFamily = useWallStore((state) => state.setHoldsFamily)

  const ids = holds.map((hold) => hold.id)
  const type = sharedHoldType(holds)
  /* A group of volumes from different families lights no tab, and its shapes
     show the armed family until a tab click makes them one */
  const memberFamilies = new Set(holds.map((hold) => volumeFamilyOf(hold.variant)))
  const sharedFamily = memberFamilies.size === 1 ? [...memberFamilies][0] : null
  const shownFamily = sharedFamily ?? volumeFamily

  const families: FamilyOption[] = type !== 'volume' ? [] : VOLUME_FAMILIES.map((family) => ({
    family,
    glyph: FAMILY_GLYPHS[family],
    active: sharedFamily === family,
  }))

  const models: ModelOption[] = type === null ? [] : getFamilyVariants(type, shownFamily).map(({ variant }) => ({
    variant,
    label: formatVariantLabel(variant),
    thumb: modelThumbUrl(variant),
    thumbSrcSet: modelThumbSrcSet(variant),
    active: holds.every((hold) => hold.variant === variant),
    unavailable: !variantChangeFits(wall.faces, wall.holds, holds, variant),
  }))

  usePreloadModels(type === 'volume' ? LATER_FAMILY_MODELS : null)

  return {
    families,
    models,
    mixedTypes: holds.length > 0 && type === null,
    holdCount: Math.max(holds.length, 1),
    random: {
      /* Lit while the next tap rolls its own model; the tiles still say what
         each selected hold is */
      active: type !== null && (variantByType[type] ?? null) === null,
      /* Spent when any member has no other model that would fit */
      unavailable: !rollFits(wall.faces, wall.holds, holds),
    },
    pickModel: (variant: string) => {
      setSelectedVariant(variant)
      setHoldsVariant(ids, variant)
    },
    /* Every family builds each shape to the same box, so a tab is never greyed out */
    pickFamily: (family: VolumeFamily) => {
      setVolumeFamily(family)
      setHoldsFamily(ids, family)
    },
    pickRandom: () => {
      setSelectedVariant(null)
      rollHoldsVariant(ids)
    },
  }
}
