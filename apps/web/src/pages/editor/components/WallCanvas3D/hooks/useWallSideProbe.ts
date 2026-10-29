import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'
import { computeFaceTransforms, faceLocalToWorld } from '@crimp-studio/wall-geometry'
import { wallCenteringOffset } from '../utils/wallCentering'
import { sideHandle, type WallSide } from '../utils/wallResize'
import { publishWallSideAnchor } from '../utils/wallSideAnchors'

const SIDES: WallSide[] = ['left', 'right', 'top']

/**
 * Projects each side's handle, and its 100cm ruler, to the canvas every frame
 * while Shape Panels is out (ADR-020). Reads the wall as drawn, so a handle
 * rides the side it is dragging. Renders nothing; see `wallSideAnchors`.
 */
export function useWallSideProbe() {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const shows = useWallStore((state) => state.editorMode === 'shape')
  const committed = useWallStore((state) => state.wall.faces)
  const held = useWallStore((state) => state.heldWallResize)
  const faces = held?.tree ?? committed
  const width = useWallStore((state) => state.wall.width)
  const height = useWallStore((state) => state.wall.height)

  const point = useRef(new THREE.Vector3())
  const transforms = useMemo(() => computeFaceTransforms(faces), [faces])
  /* The dragged side's handle stays on the edge it started on, where the wall was */
  const handles = useMemo(() => SIDES.map((side) => {
    const pinned = held?.side === side ? sideHandle(committed, side) ?? undefined : undefined
    return [side, sideHandle(faces, side, pinned)] as const
  }), [faces, committed, held?.side])
  const centering = useMemo(() => wallCenteringOffset(width, height), [width, height])

  useEffect(() => {
    if (!shows) SIDES.forEach((side) => publishWallSideAnchor(side, null))
  }, [shows])

  useFrame(() => {
    if (!shows) return
    const toScreen = (faceId: string, [u, v]: readonly [number, number]) => {
      point.current.copy(faceLocalToWorld(transforms[faceId], u, v)).add(centering).project(camera)
      return {
        x: ((point.current.x + 1) / 2) * size.width,
        y: ((1 - point.current.y) / 2) * size.height,
        inFront: point.current.z < 1,
      }
    }
    for (const [side, handle] of handles) {
      if (!handle || !transforms[handle.faceId]) { publishWallSideAnchor(side, null); continue }
      const at = toScreen(handle.faceId, handle.at)
      const outward = toScreen(handle.faceId, handle.outward)
      const from = toScreen(handle.faceId, handle.edge[0])
      const to = toScreen(handle.faceId, handle.edge[1])
      publishWallSideAnchor(side, {
        x: at.x, y: at.y, outwardX: outward.x, outwardY: outward.y,
        fromX: from.x, fromY: from.y, toX: to.x, toY: to.y,
        onScreen: at.inFront, measure: handle.measure, lengthCm: handle.lengthCm,
      })
    }
  })
}
