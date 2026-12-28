import { useCallback, useState } from 'react'
import { CLIMBER_LOOKS, type ClimberLook } from '../config/climberConfig'

const LOOK_KEY = 'crimp.problems.climber'
const isLook = (value: string | null): value is ClimberLook => CLIMBER_LOOKS.some((look) => look === value)

/** Who climbs the wall, remembered between visits */
export function useClimberLook() {
  const [look, setLook] = useState<ClimberLook>(() => {
    const saved = localStorage.getItem(LOOK_KEY)
    return isLook(saved) ? saved : CLIMBER_LOOKS[0]
  })
  const pick = useCallback((next: ClimberLook) => {
    localStorage.setItem(LOOK_KEY, next)
    setLook(next)
  }, [])

  return { look, pick }
}
