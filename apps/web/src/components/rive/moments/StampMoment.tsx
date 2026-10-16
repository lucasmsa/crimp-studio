import { useStampMoment } from '@/hooks/rive/useStampMoment'
import type { StampKind } from '@/lib/rive/moments'
import { RiveMoment } from '../RiveMoment'

/** One gym-tape stamp play: wall saved, or cut made (ADR-016) */
export default function StampMoment({ kind }: { kind: StampKind }) {
  const { canvasRef, status } = useStampMoment(kind)
  return <RiveMoment canvasRef={canvasRef} status={status} testId={`stamp-${kind}`} />
}
