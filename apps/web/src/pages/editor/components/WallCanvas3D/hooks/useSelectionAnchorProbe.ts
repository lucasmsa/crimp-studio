import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'
import { resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { faceSelectionAnchor, holdSelectionAnchor, holdsSelectionAnchor } from '../utils/selectionAnchorPoint'
import { wallCenteringOffset } from '../utils/wallCentering'
import { previewFaceTree } from '../utils/previewFaceTree'
import { publishSelectionAnchor } from '../utils/selectionAnchor'

/**
 * Projects whatever is selected to a point on the canvas, every frame, for the
 * line that runs from the pinned controls to it.
 *
 * It renders nothing. The projection has to happen inside the scene, where the
 * camera is, but the line it feeds is DOM, so this writes to a mutable box
 * rather than to state (see `selectionAnchor`).
 */
export function useSelectionAnchorProbe() {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const wall = useWallStore((state) => state.wall)
  const shapePreview = useWallStore((state) => state.shapePreview)
  const selectedHoldIds = useWallStore((state) => state.selectedHoldIds)
  const selectedFaceId = useWallStore((state) => state.selectedFaceId)
  const heldHold = useWallStore((state) => state.heldHold)

  const projected = useRef(new THREE.Vector3())

  const anchor = useMemo(() => {
    const faces = previewFaceTree(wall.faces, shapePreview)
    const { transforms, byId } = resolveWallSurfaces(faces)
    const selectedHolds = wall.holds.filter((hold) => selectedHoldIds.includes(hold.id))
    if (selectedHolds.length > 1) {
      const groupAnchor = holdsSelectionAnchor(transforms, selectedHolds)
      if (groupAnchor) return groupAnchor
    }
    const hold = selectedHolds[0]

    /* The cord runs to the hold you can see, which during a drag is the one in
       your hand rather than the one the wall still has */
    const carried =
      hold && heldHold?.id === hold.id
        ? { ...hold, faceId: heldHold.faceId, u: heldHold.u, v: heldHold.v }
        : hold

    if (carried && transforms[carried.faceId]) return holdSelectionAnchor(transforms, carried)
    if (selectedFaceId && byId[selectedFaceId]) return faceSelectionAnchor(faces, transforms, selectedFaceId)
    return null
  }, [wall.faces, wall.holds, selectedHoldIds, selectedFaceId, heldHold, shapePreview])

  const centering = useMemo(
    () => wallCenteringOffset(wall.width, wall.height),
    [wall.width, wall.height],
  )

  useFrame(() => {
    if (!anchor) {
      publishSelectionAnchor(0, 0, false)
      return
    }

    projected.current.copy(anchor).add(centering).project(camera)
    publishSelectionAnchor(
      ((projected.current.x + 1) / 2) * size.width,
      ((1 - projected.current.y) / 2) * size.height,
      projected.current.z < 1,
    )
  })

  return null
}
