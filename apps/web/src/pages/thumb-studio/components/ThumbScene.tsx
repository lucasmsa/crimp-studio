import { useRef } from 'react'
import { CM_TO_M } from '@crimp-studio/wall-geometry'
import { colors } from '@/lib/colors'
import { getToonGradientMap } from '@/lib/three/toon'
import { EditorLights } from '@/pages/editor/components/WallCanvas3D/components/EditorLights'
import { Hold3D } from '@/pages/editor/components/WallCanvas3D/components/Hold3D'
import { toonConfig } from '@/pages/editor/components/WallCanvas3D/config/sceneStyleConfig'
import { useReadyAfterSettle } from '../hooks/useThumbShot'
import { useThumbView } from '../hooks/useThumbView'
import type { ThumbShot } from '../utils/thumbCatalog'

/* The hold's pop-in spring is underdamped; this is past its last wobble */
const SETTLE_MS = 1500

/** One hold on a patch of painted wall, lit and outlined as in the editor */
export function ThumbScene({ shot, canvasPx }: { shot: ThumbShot; canvasPx: number }) {
  const hold = useThumbView(shot, canvasPx)
  const dragging = useRef(false)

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
