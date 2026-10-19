import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'
import { resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { faceSelectionAnchor, holdReachPoint, holdSelectionAnchor, holdsSelectionAnchor } from '../utils/selectionAnchorPoint'
import { frameAround, type ScreenDisc } from '../utils/selectionFrame'
import { wallCenteringOffset } from '../utils/wallCentering'
import { previewFaceTree } from '../utils/previewFaceTree'
import { holdFramesOn } from '../utils/holdFrames'
import { onFace } from '@/stores/utils/holdMounts'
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
  const heldHolds = useWallStore((state) => state.heldHolds)

  const projected = useRef(new THREE.Vector3())

  const anchor = useMemo(() => {
    const faces = previewFaceTree(wall.faces, shapePreview)
    const { transforms, byId } = resolveWallSurfaces(faces)
    const selectedHolds = wall.holds.filter((hold) => selectedHoldIds.includes(hold.id)).map((hold) => {
      const preview = heldHolds.find((candidate) => candidate.id === hold.id)
      return preview ? onFace(hold, preview.faceId, preview.u, preview.v) : hold
    })
    const frameOf = holdFramesOn(wall.holds, transforms)
    if (selectedHolds.length > 1) {
      const groupAnchor = holdsSelectionAnchor(frameOf, selectedHolds)
      const members = selectedHolds.flatMap((hold) => {
        const frame = frameOf(hold)
        return frame ? [{ center: holdSelectionAnchor(frame, hold), reach: holdReachPoint(frame, hold) }] : []
      })
      if (groupAnchor) return { point: groupAnchor, members }
    }
    const hold = selectedHolds[0]
    const frame = hold && frameOf(hold)

    if (hold && frame) return { point: holdSelectionAnchor(frame, hold), members: [] }
    if (selectedFaceId && byId[selectedFaceId]) return { point: faceSelectionAnchor(faces, transforms, selectedFaceId), members: [] }
    return null
  }, [wall.faces, wall.holds, selectedHoldIds, selectedFaceId, heldHolds, shapePreview])

  const centering = useMemo(
    () => wallCenteringOffset(wall.width, wall.height),
    [wall.width, wall.height],
  )

  const toScreen = (point: THREE.Vector3) => {
    projected.current.copy(point).add(centering).project(camera)
    return {
      x: ((projected.current.x + 1) / 2) * size.width,
      y: ((1 - projected.current.y) / 2) * size.height,
      inFront: projected.current.z < 1,
    }
  }

  useFrame(() => {
    if (!anchor) {
      publishSelectionAnchor(0, 0, false)
      return
    }

    /* A group is framed from each hold's reach, so the frame hugs what is
       selected and the cord can end on it rather than on bare wall between */
    const discs: ScreenDisc[] = []
    for (const member of anchor.members) {
      const center = toScreen(member.center)
      const reach = toScreen(member.reach)
      if (center.inFront) discs.push({ x: center.x, y: center.y, r: Math.hypot(reach.x - center.x, reach.y - center.y) })
    }
    const point = toScreen(anchor.point)
    publishSelectionAnchor(point.x, point.y, point.inFront, frameAround(discs))
  })

  return null
}
