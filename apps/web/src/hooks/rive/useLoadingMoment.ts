import { useEffect } from 'react'
import { MOMENT_SPECS } from '@/lib/rive/momentSpecs'
import { useRiveMoment } from '../useRiveMoment'

/** The rope moment, with the carabiner following the real model-preload progress (0 to 100) */
export function useLoadingMoment(progress: number) {
  const moment = useRiveMoment(MOMENT_SPECS.loading)
  const { status, setNumber } = moment

  useEffect(() => {
    if (status === 'ready') setNumber('progress', progress)
  }, [progress, status, setNumber])

  return moment
}
