import { useRiveMoment } from '@/hooks/useRiveMoment'
import { MOMENT_SPECS } from '@/lib/rive/momentSpecs'
import { RiveMoment } from '../RiveMoment'

/** Fanned blank cards in a wall library with nothing saved (ADR-016) */
export default function EmptyLibraryMoment() {
  const { canvasRef, status } = useRiveMoment(MOMENT_SPECS.emptyLibrary)
  return <RiveMoment canvasRef={canvasRef} status={status} testId="empty-library-moment" />
}
