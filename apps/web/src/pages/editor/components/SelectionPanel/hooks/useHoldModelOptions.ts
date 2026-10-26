import { useTranslation } from 'react-i18next'
import type { Hold } from '@/stores/wallStore'
import { useWallStore } from '@/stores/wallStore'
import { sharedHoldType } from '@/stores/utils/sharedHoldType'
import { getFamilyModelPaths, getFamilyVariants } from '../../WallCanvas3D/utils/holdModels'
import { usePreloadModels } from '../../../hooks/usePreloadModels'
import { VOLUME_FAMILIES, volumeFamilyOf, type VolumeFamily } from '../../../config/volumeFamilies'
import { formatVariantLabel } from '../../../utils/variantLabel'
import { modelThumbSrcSet, modelThumbUrl } from '../../../utils/holdThumbs'
import { FAMILY_GLYPHS, type GlyphLayer } from '../../../config/holdGlyphs'
import { familyChangePlan, rollFits, variantChangePlan } from '../../ToolRail/utils/holdChangeFits'
import { useSwapPreviewStore } from '@/stores/swapPreview'
import { useUnavailableReason } from '../../../hooks/useUnavailableReason'

export interface FamilyOption {
  family: VolumeFamily
  glyph: GlyphLayer[]
  active: boolean
  /** Names and marks the holds this family would take off a volume, while hovered (ADR-018) */
  preview: () => void
  press: () => void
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
  /** Why it is unavailable, for the tooltip and for a press */
  reason?: string
  /** Picks the model, or says why it cannot */
  press: () => void
  /** Names and marks the holds this model would take off a volume, while hovered (ADR-018) */
  preview: () => void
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
  const { t } = useTranslation()
  const { explain, withdraw } = useUnavailableReason('hold')
  const wall = useWallStore((state) => state.wall)
  const variantByType = useWallStore((state) => state.variantByType)
  const volumeFamily = useWallStore((state) => state.volumeFamily)
  const setSelectedVariant = useWallStore((state) => state.setSelectedVariant)
  const setHoldsVariant = useWallStore((state) => state.setHoldsVariant)
  const rollHoldsVariant = useWallStore((state) => state.rollHoldsVariant)
  const setVolumeFamily = useWallStore((state) => state.setVolumeFamily)
  const setHoldsFamily = useWallStore((state) => state.setHoldsFamily)
  const showSwapPreview = useSwapPreviewStore((state) => state.show)
  const clearSwapPreview = useSwapPreviewStore((state) => state.clear)

  const ids = holds.map((hold) => hold.id)
  const type = sharedHoldType(holds)
  /* A group of volumes from different families lights no tab, and its shapes
     show the armed family until a tab click makes them one */
  const memberFamilies = new Set(holds.map((hold) => volumeFamilyOf(hold.variant)))
  const sharedFamily = memberFamilies.size === 1 ? [...memberFamilies][0] : null
  const shownFamily = sharedFamily ?? volumeFamily

  /* A swap that takes holds off a volume says how many before the click and after it */
  const wouldDrop = (count: number) => t('editor.resize.wouldDrop', { count })
  const previewDropping = (dropping: string[]) => {
    showSwapPreview(dropping)
    if (dropping.length) explain(wouldDrop(dropping.length))
  }
  const endPreview = () => {
    const count = useSwapPreviewStore.getState().droppingHoldIds.length
    clearSwapPreview()
    if (count) withdraw(wouldDrop(count))
  }
  const afterSwap = (dropping: string[]) => {
    clearSwapPreview()
    if (dropping.length) explain(t('editor.resize.dropped', { count: dropping.length }))
  }
  const pickFamily = (family: VolumeFamily, dropping: string[]) => {
    setVolumeFamily(family)
    setHoldsFamily(ids, family)
    afterSwap(dropping)
  }

  const families: FamilyOption[] = type !== 'volume' ? [] : VOLUME_FAMILIES.map((family) => {
    /* Every family builds each shape to the same box, so a tab is never greyed out */
    const dropping = familyChangePlan(wall.faces, wall.holds, holds, family).droppedHoldIds
    return {
      family,
      glyph: FAMILY_GLYPHS[family],
      active: sharedFamily === family,
      preview: () => previewDropping(dropping),
      press: () => pickFamily(family, dropping),
    }
  })

  const wontFit = t('editor.hold.wontFit', { count: Math.max(holds.length, 1) })
  const pickModel = (variant: string, dropping: string[]) => {
    setSelectedVariant(variant)
    setHoldsVariant(ids, variant)
    afterSwap(dropping)
  }
  const pickRandom = () => {
    setSelectedVariant(null)
    rollHoldsVariant(ids)
  }

  const models: ModelOption[] = type === null ? [] : getFamilyVariants(type, shownFamily).map(({ variant }) => {
    const plan = variantChangePlan(wall.faces, wall.holds, holds, variant)
    const unavailable = plan.changed && !plan.clear
    const dropping = unavailable ? [] : plan.droppedHoldIds
    const label = formatVariantLabel(variant)
    return {
      variant,
      label,
      thumb: modelThumbUrl(variant),
      thumbSrcSet: modelThumbSrcSet(variant),
      active: holds.every((hold) => hold.variant === variant),
      unavailable,
      reason: unavailable ? wontFit : undefined,
      press: unavailable ? () => explain(wontFit) : () => pickModel(variant, dropping),
      preview: () => previewDropping(dropping),
    }
  })
  /* Spent when any member has no other model that would fit */
  const randomUnavailable = !rollFits(wall.faces, wall.holds, holds)

  usePreloadModels(type === 'volume' ? LATER_FAMILY_MODELS : null)

  return {
    families,
    models,
    mixedTypes: holds.length > 0 && type === null,
    random: {
      /* Lit while the next tap rolls its own model; the tiles still say what
         each selected hold is */
      active: type !== null && (variantByType[type] ?? null) === null,
      unavailable: randomUnavailable,
      title: randomUnavailable ? wontFit : t('editor.model.randomHint'),
      press: randomUnavailable ? () => explain(wontFit) : pickRandom,
    },
    endPreview,
  }
}
