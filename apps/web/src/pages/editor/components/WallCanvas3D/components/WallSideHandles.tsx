import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { handleFaceStyle } from '../config/resizeHandleConfig'
import { wallSideHitStyle, wallSideStripStyle } from '../config/wallSideHandleConfig'
import { useWallSideHandles, WALL_SIDES } from '../hooks/useWallSideHandles'

const DETAIL = 'mt-0.5 block max-w-56 font-body text-[11px] font-medium normal-case tracking-normal'

/**
 * The wall's left, right and top sides as handles over the canvas, in Shape
 * Panels (ADR-020), with a chip beside the dragged one that reads the size it
 * would land at, the holds it takes off, and why, when it cannot land.
 */
export function WallSideHandles() {
  const { t } = useTranslation()
  const { shows, active, held, chip, chipText, refFor, stripRefFor, handlersFor } = useWallSideHandles()
  if (!shows) return null

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {WALL_SIDES.map((side) => (
        <div
          key={`strip-${side}`}
          ref={stripRefFor(side)}
          aria-hidden="true"
          data-testid={`wall-side-strip-${side}`}
          className="pointer-events-auto absolute left-0 top-0"
          style={{ ...wallSideStripStyle(side), visibility: 'hidden' }}
          {...handlersFor(side)}
        />
      ))}
      {WALL_SIDES.map((side) => (
        <div
          key={side}
          ref={refFor(side)}
          role="button"
          tabIndex={0}
          aria-label={t(`editor.wallSide.handle.${side}`)}
          title={t('editor.wallSide.hint')}
          data-testid={`wall-side-${side}`}
          className="touch-target pointer-events-auto absolute left-0 top-0 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-foreground"
          style={{ ...wallSideHitStyle(side), visibility: 'hidden' }}
          {...handlersFor(side)}
        >
          <span style={handleFaceStyle(active === side || held?.side === side)} />
        </div>
      ))}
      {held && chipText && (
        <div
          ref={chip}
          className={cn(
            'pointer-events-none absolute left-0 top-0 border-2 bg-card px-2 py-0.5 font-heading text-xs font-semibold uppercase tracking-wider',
            held.refusal ? 'border-destructive text-destructive' : 'border-foreground text-foreground',
          )}
          style={{ visibility: 'hidden' }}
          data-testid="wall-side-chip"
        >
          {chipText.value}
          {chipText.takes && <span className={DETAIL} data-testid="wall-side-takes">{chipText.takes}</span>}
          {chipText.refusal && <span className={DETAIL} data-testid="wall-side-refusal">{chipText.refusal}</span>}
        </div>
      )}
    </div>
  )
}
