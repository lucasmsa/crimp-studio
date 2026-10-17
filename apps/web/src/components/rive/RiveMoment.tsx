import { cn } from '@/lib/utils'
import type { RiveMomentStatus } from '@/hooks/useRiveMoment'

interface RiveMomentProps {
  /** canvasRef and status from useRiveMoment in the parent, which also fires the moment's inputs */
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  status: RiveMomentStatus
  /** Names the picture for screen readers; omit for decoration that repeats nearby text */
  label?: string
  className?: string
  testId?: string
  onPointerEnter?: () => void
  onPointerLeave?: () => void
  onFocus?: () => void
  onBlur?: () => void
}

/** The canvas a Rive moment draws on (ADR-016) */
export function RiveMoment({ canvasRef, status, label, className, testId, ...handlers }: RiveMomentProps) {
  return (
    <canvas
      ref={canvasRef}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-status={status}
      data-testid={testId}
      className={cn('block h-full w-full', className)}
      {...handlers}
    />
  )
}
