import { useLayoutEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { CM_TO_M } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { colors } from '@/lib/colors'
import { getToonGradientMap } from '@/lib/three/toon'
import { EditorLights } from '@/pages/editor/components/WallCanvas3D/components/EditorLights'
import { Hold3D } from '@/pages/editor/components/WallCanvas3D/components/Hold3D'
import { toonConfig } from '@/pages/editor/components/WallCanvas3D/config/sceneStyleConfig'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { useReadyAfterSettle } from '../hooks/useThumbShot'
import { frameHold } from '../utils/thumbFraming'
import type { ThumbShot } from '../utils/thumbCatalog'

/* The hold's pop-in spring is underdamped; this is past its last wobble */
const SETTLE_MS = 1500

/** One hold on a patch of painted wall, lit and outlined as in the editor */
export function ThumbScene({ shot, canvasPx }: { shot: ThumbShot; canvasPx: number }) {
  const hold = useMemo<Hold>(() => ({
    id: 'thumb',
    type: shot.type,
    faceId: 'thumb',
    u: 0,
    v: 0,
    size: 10,
    variant: shot.variant,
    color: shot.color,
    finish: shot.finish === 'plain' ? undefined : shot.finish,
    chalk: shot.chalk || undefined,
  }), [shot])
  const view = useMemo(() => frameHold(measureHoldFootprint(shot.type, shot.variant, 10), shot.frame, canvasPx), [shot, canvasPx])
  const camera = useThree((state) => state.camera)
  const dragging = useRef(false)

  useLayoutEffect(() => {
    camera.position.set(...view.position)
    camera.zoom = view.zoom
    camera.lookAt(...view.target)
    camera.updateProjectionMatrix()
  }, [camera, view])

  return (
    <>
      <EditorLights />
      <mesh receiveShadow position={[0, 0, -0.001]}>
        <planeGeometry args={[200 * CM_TO_M, 200 * CM_TO_M]} />
        <meshToonMaterial color={colors.wall.surface} gradientMap={getToonGradientMap(toonConfig.gradientSteps)} />
      </mesh>
      <Hold3D hold={hold} isSelected={false} isDraggingAny={dragging} onPointerDown={() => {}} />
      <ReadySignal />
    </>
  )
}

/* Mounts only once Hold3D's model has loaded, since both sit in one Suspense */
function ReadySignal() {
  useReadyAfterSettle(SETTLE_MS)
  return null
}
