import { useTranslation } from 'react-i18next'
import type { Hold } from '@/stores/wallStore'
import { Button } from '@/components/ui/button'
import { LookOptions } from '../../LookOptions'
import { sectionLabel, swatchAction } from '../../../config/editorControlStyles'
import { useHoldControls } from '../hooks/useHoldControls'
import { ModelOptions } from './ModelOptions'
import { SelectionCard } from './SelectionCard'

interface HoldControlsProps {
  holds: Hold[]
  cardRef: React.RefObject<HTMLDivElement | null>
}

/**
 * The selected hold's card: its model and its look, then what you do to a hold
 * already on the wall. The rail picks the type; everything after the type is
 * chosen here, on a hold, and the next tap places the same (ADR-015, amended).
 */
export function HoldControls({ holds, cardRef }: HoldControlsProps) {
  const { t } = useTranslation()
  const { label, groupControls, rotateBlocked, selectSameColor, rotate, remove } = useHoldControls(holds)

  return (
    <SelectionCard label={label} testId="hold-popover" cardRef={cardRef}>
      {groupControls && <h2 className={sectionLabel} data-testid="selected-hold-count">{label}</h2>}
      <ModelOptions holds={holds} />
      <LookOptions />
      {selectSameColor && (
        <button type="button" className={swatchAction} onClick={selectSameColor} data-testid="hold-select-same-color">
          {t('editor.selection.selectSameColor')}
        </button>
      )}

      <div className="flex gap-1.5 pt-1 [&>button]:flex-1">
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
