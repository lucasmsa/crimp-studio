import type { ReactNode } from 'react'
import { useLoadingMoment } from '@/hooks/rive/useLoadingMoment'
import { RiveMoment } from '../RiveMoment'

interface LoadingMomentProps {
  progress: number
  /** Shown until the rope is ready, and kept if it fails to load */
  fallback: ReactNode
}

/** The editor's loading rope (ADR-016) */
export default function LoadingMoment({ progress, fallback }: LoadingMomentProps) {
  const { canvasRef, status } = useLoadingMoment(progress)

  return (
    <div className="relative h-40 w-80" data-testid="loading-moment">
      {status !== 'ready' && <div className="absolute inset-0 flex items-center justify-center">{fallback}</div>}
      <RiveMoment canvasRef={canvasRef} status={status} className={status === 'ready' ? undefined : 'invisible'} />
    </div>
  )
}
