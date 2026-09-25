import { useTranslation } from 'react-i18next'
import type { Hold } from '@/stores/wallStore'
import { Button } from '@/components/ui/button'
import { ColorSwatches } from '../../ColorSwatches'
import { HOLD_SWATCHES } from '../../../config/holdSwatches'
import { sectionLabel, swatchAction } from '../../../config/editorControlStyles'
import { useHoldControls } from '../hooks/useHoldControls'
import { SelectionCard } from './SelectionCard'

interface HoldControlsProps {
  holds: Hold[]
  cardRef: React.RefObject<HTMLDivElement | null>
}

/**
 * The selected hold's controls: its colour, and the two things you do to a hold
 * that is already on the wall. Type and model belong to the next placement, so
 * they stay in the rail rather than being repeated here.
 */
export function HoldControls({ holds, cardRef }: HoldControlsProps) {
  const { t } = useTranslation()
  const { color, mixed, label, groupControls, rotateBlocked, setColor, selectSameColor, rotate, remove } = useHoldControls(holds)

  return (
    <SelectionCard label={label} testId="hold-popover" cardRef={cardRef}>
      {groupControls && <h2 className={sectionLabel} data-testid="selected-hold-count">{label}</h2>}
      <h2 className={sectionLabel}>{t('editor.colors.holdColor')}</h2>
      {mixed && <p className="text-xs text-muted-foreground" data-testid="mixed-hold-colors">{t('editor.selection.mixedColors')}</p>}
      <ColorSwatches
        swatches={HOLD_SWATCHES}
        value={color}
        labelPrefix="editor.swatches"
        testIdPrefix="hold-swatches"
        onPick={setColor}
      />
      {selectSameColor && (
        <button type="button" className={swatchAction} onClick={selectSameColor} data-testid="hold-select-same-color">
          {t('editor.selection.selectSameColor')}
        </button>
      )}

      <div className="flex gap-1.5 [&>button]:flex-1">
        <Button
          variant="outline"
          size="sm"
          onClick={rotate}
          disabled={rotateBlocked}
          title={rotateBlocked ? t('editor.hold.wontFit', { count: holds.length }) : undefined}
          data-testid="hold-rotate"
        >
          {t('editor.actions.rotate')}
        </Button>
        <Button variant="outline" size="sm" onClick={remove} data-testid="hold-delete">
          {t('editor.actions.delete')}
        </Button>
      </div>
    </SelectionCard>
  )
}
