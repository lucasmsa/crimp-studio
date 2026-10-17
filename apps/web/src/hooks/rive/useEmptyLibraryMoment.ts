import { useState } from 'react'
import { deviceHasNoHover } from '@/lib/rive/moments'
import { MOMENT_SPECS } from '@/lib/rive/momentSpecs'
import { useRiveMoment } from '../useRiveMoment'
import { useHoverInput } from './useHoverInput'

/** The fanned cards: still at rest, lifting only while hovered (or once, on touch) */
export function useEmptyLibraryMoment() {
  const moment = useRiveMoment(MOMENT_SPECS.emptyLibrary)
  const [noHover] = useState(deviceHasNoHover)
  const hoverProps = useHoverInput(moment.setBoolean, moment.status === 'ready', noHover)
  return { ...moment, hoverProps }
}
