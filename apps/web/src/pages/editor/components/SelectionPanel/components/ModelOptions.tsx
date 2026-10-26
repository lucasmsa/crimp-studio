import { useTranslation } from 'react-i18next'
import type { Hold } from '@/stores/wallStore'
import { cn } from '@/lib/utils'
import {
  cardChip,
  controlState,
  pictureTile,
  segmentState,
  modelTileGrid,
  pictureTileLabel,
  sectionLabel,
  swatchAction,
} from '../../../config/editorControlStyles'
import { THUMB_SIZE, TILE_SIZES_ATTR, modelTileColumns } from '../../../utils/holdThumbs'
import { useHoldModelOptions } from '../hooks/useHoldModelOptions'
import { HoldGlyph } from '../../HoldGlyph'

/**
 * The selected holds' model as pictures: family tabs for volumes, then every
 * model of the type as a render tile. Pictures are baked files, so the card
 * draws no 3D of its own.
 */
export function ModelOptions({ holds }: { holds: Hold[] }) {
  const { t } = useTranslation()
  const { families, models, mixedTypes, random, endPreview } = useHoldModelOptions(holds)

  if (mixedTypes) {
    return <p className="text-xs text-muted-foreground" data-testid="mixed-hold-types">{t('editor.selection.mixedTypes')}</p>
  }

  return (
    <div className="space-y-2" data-testid="model-options">
      <div className="flex items-center justify-between">
        <h3 className={sectionLabel}>{t('editor.model.label')}</h3>
        <button
          type="button"
          onClick={random.press}
          aria-disabled={random.unavailable || undefined}
          title={random.title}
          aria-pressed={random.active}
          className={cn(swatchAction, random.active && 'font-bold decoration-primary', random.unavailable && 'cursor-not-allowed opacity-40')}
          data-testid="place-variant-random"
        >
          {t('editor.model.random')}
        </button>
      </div>

      {families.length > 0 && (
        <div className="grid grid-cols-3" role="group" aria-label={t('editor.model.familyLabel')} data-testid="volume-families">
          {families.map((option) => (
            <button
              key={option.family}
              type="button"
              onClick={option.press}
              onPointerEnter={option.preview}
              onPointerLeave={endPreview}
              onFocus={option.preview}
              onBlur={endPreview}
              aria-pressed={option.active}
              title={t(`editor.model.familyNames.${option.family}`)}
              className={cn(
                cardChip,
                '-ml-0.5 first:ml-0',
                segmentState({ selected: option.active }),
              )}
              data-testid={`volume-family-${option.family}`}
            >
              <HoldGlyph layers={option.glyph} testId={`volume-family-glyph-${option.family}`} />
              {t(`editor.model.families.${option.family}`)}
            </button>
          ))}
        </div>
      )}

      <div className={cn('grid gap-1.5', modelTileGrid[modelTileColumns(models.length)])} data-testid="model-tiles">
        {models.map((option) => (
          <button
            key={option.variant}
            type="button"
            onClick={option.press}
            onPointerEnter={option.preview}
            onPointerLeave={endPreview}
            onFocus={option.preview}
            onBlur={endPreview}
            aria-disabled={option.unavailable || undefined}
            title={option.reason ?? option.label}
            aria-pressed={option.active}
            className={cn(pictureTile, controlState({ selected: option.active, unavailable: option.unavailable }))}
            data-testid={`place-variant-${option.variant}`}
          >
            <img
              src={option.thumb}
              srcSet={option.thumbSrcSet}
              sizes={TILE_SIZES_ATTR}
              alt=""
              width={THUMB_SIZE}
              height={THUMB_SIZE}
              loading="lazy"
              className="aspect-square h-auto w-full"
            />
            <span className={pictureTileLabel}>{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
