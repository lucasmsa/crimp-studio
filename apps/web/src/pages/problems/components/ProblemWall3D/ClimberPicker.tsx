import { useTranslation } from 'react-i18next'
import { CLIMBER_LOOKS, type ClimberLook } from '../../config/climberConfig'

interface ClimberPickerProps {
  look: ClimberLook
  onPick: (look: ClimberLook) => void
}

export function ClimberPicker({ look, onPick }: ClimberPickerProps) {
  const { t } = useTranslation()
  return (
    <div className="absolute top-4 right-4 flex gap-0.5 border-2 border-foreground bg-foreground" role="radiogroup" aria-label={t('problems.climb.who')} data-testid="climber-picker">
      {CLIMBER_LOOKS.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={look === option}
          className="min-h-10 cursor-pointer bg-card px-3 text-sm font-bold text-card-foreground outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring aria-checked:bg-foreground aria-checked:text-background"
          onClick={() => onPick(option)}
          data-testid={`climber-${option}`}
        >
          {t(`problems.climb.${option}`)}
        </button>
      ))}
    </div>
  )
}
