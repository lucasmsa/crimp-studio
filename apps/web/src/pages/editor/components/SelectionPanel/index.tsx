import { colors } from '@/lib/colors'
import { PanelControls } from './components/PanelControls'
import { HoldControls } from './components/HoldControls'
import { useSelectionPanel } from './hooks/useSelectionPanel'
import { ROPE_INK_WIDTH, ROPE_LINE_WIDTH } from './config/ropeStyle'

/**
 * The controls for whatever is selected, parked in the top right corner with a
 * cord running down to the thing they belong to.
 *
 * Parked rather than pinned to the thing: a popover that follows a panel ends up
 * over the wall it is editing, and the wall is the point. The cord is what keeps
 * the two connected, and it hangs and swings so that the connection is something
 * you watch rather than something you work out.
 */
export function SelectionPanel() {
  const { overlayRef, cardRef, ropeRef, frameRef, holds, hasHolds, showsCard } = useSelectionPanel()

  return (
    <div ref={overlayRef} className="pointer-events-none absolute inset-3 z-20 md:inset-4">
      <svg className="absolute inset-0 hidden h-full w-full md:block" aria-hidden>
        <defs>
          <path ref={ropeRef} id="selection-rope" fill="none" />
          <rect ref={frameRef} id="selection-frame" width={0} height={0} fill="none" />
        </defs>
        {/* A selected group's frame, in the cord's two strokes, square cornered */}
        <use href="#selection-frame" fill="none" stroke={colors.scene.outline} strokeWidth={ROPE_INK_WIDTH} strokeLinejoin="miter" />
        <use href="#selection-frame" fill="none" stroke={colors.dark.text} strokeWidth={ROPE_LINE_WIDTH} strokeLinejoin="miter" data-testid="selection-frame" />
        {/* Ink first, cord on top: the same stroke idiom the wall uses (ADR-005) */}
        <use
          href="#selection-rope"
          fill="none"
          stroke={colors.scene.outline}
          strokeWidth={ROPE_INK_WIDTH}
          strokeLinecap="round"
        />
        <use
          href="#selection-rope"
          fill="none"
          stroke={colors.dark.text}
          strokeWidth={ROPE_LINE_WIDTH}
          strokeLinecap="round"
        />
      </svg>

      {showsCard && (
        <div className="absolute bottom-10 left-0 right-0 md:bottom-auto md:left-auto md:right-4 md:top-4">
          {hasHolds ? (
            <HoldControls holds={holds} cardRef={cardRef} />
          ) : (
            <PanelControls cardRef={cardRef} />
          )}
        </div>
      )}
    </div>
  )
}
