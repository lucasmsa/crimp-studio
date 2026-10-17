import { useEmptyLibraryMoment } from '@/hooks/rive/useEmptyLibraryMoment'
import { RiveMoment } from '../RiveMoment'

/** Fanned blank cards in a wall library with nothing saved (ADR-016) */
export default function EmptyLibraryMoment() {
  const { canvasRef, status, hoverProps } = useEmptyLibraryMoment()
  return <RiveMoment canvasRef={canvasRef} status={status} testId="empty-library-moment" {...hoverProps} />
}
