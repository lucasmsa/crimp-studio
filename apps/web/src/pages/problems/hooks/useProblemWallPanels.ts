import { useCallback, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { useShallow } from 'zustand/react/shallow'
import { resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { colors } from '@/lib/colors'
import { useWallStore } from '@/stores/wallStore'
import { isOnFace } from '@/stores/utils/holdMounts'
import { useFaceAngleSprings } from '@/pages/editor/components/WallCanvas3D/hooks/useFaceAngleSprings'
import { seatedHoldGroups } from '@/pages/editor/components/WallCanvas3D/utils/seatedHolds'
import { boardRole } from '@/pages/editor/components/WallCanvas3D/utils/kitBoard'
import { wallCenteringOffset } from '@/pages/editor/components/WallCanvas3D/utils/wallCentering'
import type { ShownProblem } from './useShownProblem'

const NONE: never[] = []
const ignore = () => {}
const noAim = () => () => false
const noMeshRef = () => () => {}

/**
 * The wall's panels drawn read-only: nothing answers the pointer, nothing is
 * selected, and with a problem shown its holds take the problem's colour while
 * every other hold steps back to grey. Paint in the store never changes.
 */
export function useProblemWallPanels(shown: ShownProblem | null) {
  const { faces, holds, width, height } = useWallStore(useShallow((state) => ({
    faces: state.wall.faces,
    holds: state.wall.holds,
    width: state.wall.width,
    height: state.wall.height,
  })))

  const surfaces = useMemo(() => resolveWallSurfaces(faces).surfaces, [faces])
  const faceGroups = useRef(new Map<string, THREE.Group>())
  useFaceAngleSprings(faces, faceGroups, null)
  const registerFaceGroup = useCallback(
    (faceId: string) => (group: THREE.Group | null) => {
      if (group) faceGroups.current.set(faceId, group)
      else faceGroups.current.delete(faceId)
    },
    [],
  )

  /* Holds suppress their hover and grab cursor while a drag is on; held on
     for good, the same switch keeps every hold quiet under the pointer here */
  const pointerQuiet = useRef(true)

  const lit = useMemo(() => new Set(shown?.holds.map((hold) => hold.holdId)), [shown])
  const ghostIds = useMemo(() => new Set(shown?.ghosts.map((hold) => hold.id)), [shown])
  const holdGhost = useCallback((holdId: string) => ghostIds.has(holdId), [ghostIds])
  /* A fresh problem's new holds stand on the wall with the real ones, see-through until kept */
  const drawn = useMemo(() => (shown?.ghosts.length ? [...holds, ...shown.ghosts] : holds), [holds, shown])
  const holdColor = useCallback(
    (holdId: string) => (shown ? (lit.has(holdId) ? shown.color : colors.problem.dimmedHold) : undefined),
    [shown, lit],
  )

  const centering = useMemo(() => wallCenteringOffset(width, height), [width, height])

  const panels = surfaces.map((face) => {
    const onFace = drawn.filter((hold) => isOnFace(hold, face.id))
    return {
      face,
      groupRef: registerFaceGroup(face.id),
      holds: onFace,
      leavingHolds: NONE,
      riders: new Map(seatedHoldGroups(onFace, drawn).map((group) => [group.volumeId, group.facets])),
      seatedLeaving: NONE,
      leavingPanels: NONE,
      drawnSeam: null,
      cutAt: null,
      selectedHoldIds: NONE,
      registerHoldMesh: noMeshRef,
      isSelected: false,
      canBend: false,
      blockingHoldIds: NONE,
      deletingHoldIds: NONE,
      isDraggingAny: pointerQuiet,
      isDimmed: false,
      isDoomed: false,
      isCarried: false,
      isInTheWay: false,
      board: boardRole(face, faces),
      onPointerDown: ignore,
      onPointerEnter: ignore,
      onPointerMove: ignore,
      onPointerLeave: ignore,
      onHoldPointerDown: () => ignore,
      onHoldAim: noAim,
      onHoldAimEnd: ignore,
      onHoldLeft: ignore,
      onPanelLeft: ignore,
      holdColor,
      holdGhost,
    }
  })

  return { panels, centering }
}
