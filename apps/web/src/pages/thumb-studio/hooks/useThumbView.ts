import { useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import type { Hold } from '@/stores/wallStore'
import { faceMount } from '@crimp-studio/wall-geometry'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { frameHold } from '../utils/thumbFraming'
import type { ThumbShot } from '../utils/thumbCatalog'

/** The shot as a hold at the origin, with the camera aimed to frame it */
export function useThumbView(shot: ThumbShot, canvasPx: number): Hold {
  const getState = useThree((state) => state.get)

  const hold = useMemo<Hold>(() => ({
    id: 'thumb',
    type: shot.type,
    mount: faceMount('thumb'),
    u: 0,
    v: 0,
    size: 10,
    variant: shot.variant,
    color: shot.color,
    finish: shot.finish === 'plain' ? undefined : shot.finish,
    chalk: shot.chalk || undefined,
  }), [shot])

  useLayoutEffect(() => {
    const view = frameHold(measureHoldFootprint(shot.type, shot.variant, hold.size), canvasPx)
    const { camera } = getState()
    camera.position.set(...view.position)
    camera.zoom = view.zoom
    camera.lookAt(...view.target)
    camera.updateProjectionMatrix()
  }, [getState, shot, hold.size, canvasPx])

  return hold
}
