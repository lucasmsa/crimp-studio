import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { computeFaceTransforms } from '@crimp-studio/wall-geometry'
import { useWallStore } from '@/stores/wallStore'
import { holdFramesOn } from '@/pages/editor/components/WallCanvas3D/utils/holdFrames'
import { cruxArrow, holdHalfHeightCm, startStrips, topStrip, type CruxArrow, type TapeStrip } from '../utils/problemMarks'
import type { ShownProblem } from './useShownProblem'

/** Where the shown problem's tape and crux arrow go, in the wall's own frame */
export function useProblemMarks(shown: ShownProblem | null): { strips: TapeStrip[]; crux: CruxArrow | null } {
  const { faces, holds } = useWallStore(useShallow((state) => ({ faces: state.wall.faces, holds: state.wall.holds })))

  return useMemo(() => {
    if (!shown) return { strips: [], crux: null }
    const all = shown.ghosts.length ? [...holds, ...shown.ghosts] : holds
    const frameOf = holdFramesOn(all, computeFaceTransforms(faces))
    const byId = new Map(all.map((hold) => [hold.id, hold]))
    const placed = (holdId: string) => {
      const hold = byId.get(holdId)
      const frame = hold && frameOf(hold)
      return hold && frame ? { hold, frame } : null
    }

    const strips = shown.holds.flatMap((problemHold) => {
      const at = placed(problemHold.holdId)
      if (!at) return []
      if (problemHold.role === 'start') return startStrips(at.frame, problemHold.hands ?? 1, holdHalfHeightCm(at.hold))
      if (problemHold.role === 'top') return [topStrip(at.frame, holdHalfHeightCm(at.hold))]
      return []
    })

    const from = shown.crux && placed(shown.crux.move.fromHoldId)
    const to = shown.crux && placed(shown.crux.move.toHoldId)
    return { strips, crux: from && to ? cruxArrow(from.frame, to.frame) : null }
  }, [shown, faces, holds])
}
