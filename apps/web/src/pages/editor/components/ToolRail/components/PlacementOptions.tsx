import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { colors } from '@/lib/colors'
import {
  controlState,
  holdTypeButtonBase,
  sectionLabel,
} from '../../../config/editorControlStyles'
import { usePlacementOptions } from '../hooks/usePlacementOptions'

/**
 * The hold tool's setting: the type the next tap bolts on, which is also the
 * type of holds picked by hand (ADR-008). Model and look are on the hold card.
 */
export function PlacementOptions() {
  const { t } = useTranslation()
  const { types, holdCount, pickType } = usePlacementOptions()

  const wontFit = t('editor.hold.wontFit', { count: holdCount })

  return (
    <div className="space-y-3 border-t-2 border-border pt-3" data-testid="placement-options">
      <h3 className={sectionLabel}>{t('editor.holdTypes.label')}</h3>
      <div className="grid grid-cols-2 gap-2">
        {types.map((option) => (
          <button
            key={option.type}
            onClick={() => pickType(option.type)}
            disabled={option.unavailable}
            title={option.unavailable ? wontFit : undefined}
            aria-pressed={option.active}
            className={cn(
              holdTypeButtonBase,
              controlState({ selected: option.active, unavailable: option.unavailable }),
            )}
            data-testid={`place-hold-type-${option.type}`}
          >
            <span
              aria-hidden
              className="h-2 w-2 shrink-0 rounded-full border border-foreground/40"
              style={{ backgroundColor: colors.holds[option.type] }}
            />
            {t(`editor.holdTypes.${option.type}`)}
          </button>
        ))}
      </div>
    </div>
  )
}
