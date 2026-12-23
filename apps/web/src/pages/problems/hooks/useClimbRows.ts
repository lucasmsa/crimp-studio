import { useMemo } from 'react'
import type { Motion } from '@crimp-studio/route-gen'
import { climbRows, type ClimbRow } from '../utils/climbRows'
import type { ShownProblem } from './useShownProblem'

const NO_ROWS: ClimbRow[] = []

/** The moves of the shown problem, one row a hand move; none until its climb is planned */
export function useClimbRows(shown: ShownProblem | null, motion: Motion | null): ClimbRow[] {
  const beta = shown?.beta, holds = shown?.holds
  return useMemo(() => (beta && holds && motion ? climbRows(beta, motion, holds) : NO_ROWS), [beta, holds, motion])
}
