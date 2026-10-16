import { useRiveMoment } from '@/hooks/useRiveMoment'
import { MOMENT_SPECS } from '@/lib/rive/momentSpecs'
import { RiveMoment } from '../RiveMoment'

/** The T-nut wave over a wall with no holds yet (ADR-016) */
export default function EmptyWallMoment() {
  const { canvasRef, status } = useRiveMoment(MOMENT_SPECS.emptyWall)
  return <RiveMoment canvasRef={canvasRef} status={status} testId="empty-wall-moment" />
}
