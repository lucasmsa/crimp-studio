import { Pause, Play, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { CLIMB_ACTIONS, type ClimbAction } from '../../config/climberConfig'
import type { Climb } from '../../hooks/useClimb'

const ICONS = { play: Play, pause: Pause, replay: RotateCcw } satisfies Record<ClimbAction, typeof Play>

export function ClimbControls({ climb: { phase, act } }: { climb: Climb }) {
  const { t } = useTranslation()
  return (
    <div className="absolute bottom-4 left-4 flex gap-3" role="group" aria-label={t('problems.climb.label')} data-testid="climb-controls" data-phase={phase}>
      {CLIMB_ACTIONS[phase].map((action, i) => {
        const Icon = ICONS[action]
        return (
          /* Keyed by place, so the main button keeps keyboard focus as Play turns into Pause */
          <Button key={i} size="lg" variant={i === 0 ? 'default' : 'outline'} onClick={() => act(action)} data-testid={`climb-${action}`}>
            <Icon aria-hidden />
            {t(`problems.climb.${action}`)}
          </Button>
        )
      })}
    </div>
  )
}
