import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

interface Swatch {
  key: string
  hex: string
}

interface ColorSwatchesProps {
  swatches: Swatch[]
  value?: string
  /** i18n prefix the swatch keys hang off, e.g. editor.swatches */
  labelPrefix: string
  testIdPrefix: string
  onPick: (hex: string) => void
}

/** A row of colour dots. The only way to set a colour: there is no wheel */
export function ColorSwatches({
  swatches,
  value,
  labelPrefix,
  testIdPrefix,
  onPick,
}: ColorSwatchesProps) {
  const { t } = useTranslation()
  const active = value?.toUpperCase()

  return (
    <div className="flex flex-wrap gap-1 pointer-coarse:gap-3" data-testid={testIdPrefix}>
      {swatches.map((swatch) => (
        <button
          key={swatch.key}
          onClick={() => onPick(swatch.hex)}
          title={t(`${labelPrefix}.${swatch.key}`)}
          aria-label={t(`${labelPrefix}.${swatch.key}`)}
          aria-pressed={active === swatch.hex}
          className={cn(
            /* A thin inset ring keeps white and black swatches off the card;
               the pick gets a ring set off by a gap of card, not a thicker border */
            /* A finger gets a bigger dot and a 44px pitch: 32 drawn, 12 apart */
            'touch-target h-[22px] w-[22px] shrink-0 cursor-pointer rounded-full transition-transform pointer-coarse:h-8 pointer-coarse:w-8',
            'shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--color-foreground)_35%,transparent)]',
            'hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground',
            active === swatch.hex &&
              'shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--color-foreground)_35%,transparent),0_0_0_2px_var(--color-card),0_0_0_4px_var(--color-foreground)]',
          )}
          style={{ backgroundColor: swatch.hex }}
          data-testid={`${testIdPrefix}-${swatch.key}`}
        />
      ))}
    </div>
  )
}
