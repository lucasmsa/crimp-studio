import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import { WallScene } from './components/WallScene'
import { SeamAngleLabel } from './components/SeamAngleLabel'
import { CAMERA } from './constants/editor3d'
import { HoldSelectionBox } from './components/HoldSelectionBox'
import { ResizeHandles } from './components/ResizeHandles'
import { WallSideHandles } from './components/WallSideHandles'
import { useCanvasDeselect } from './hooks/useCanvasDeselect'
import { useSceneRoom } from './hooks/useSceneRoom'

export function WallCanvas3D() {
  const handleMissed = useCanvasDeselect()
  const room = useSceneRoom()

  return (
    <div
      data-wall-canvas
      className="relative h-full w-full overflow-hidden rounded-lg border-2 border-border"
      style={{ backgroundImage: `linear-gradient(to bottom, ${room.top}, ${room.bottom})` }}
    >
      <Canvas
        camera={{
          fov: CAMERA.FOV,
          near: CAMERA.NEAR,
          far: CAMERA.FAR,
          position: [0, 0, CAMERA.INITIAL_DISTANCE],
        }}
        /* PCF softens by each light's shadow-radius. PCFSoftShadowMap is plain PCF
           in r182 and gone in r186; VSM blurred as softly but doubled the work of
           every drawn frame by re-blurring the shadow map (ADR-022) */
        shadows={{ type: THREE.PCFShadowMap }}
        /* No tone mapping: the filmic curve rolls the top of the range off, which
           turns a white painted panel grey and softens the cel bands it is
           supposed to keep hard */
        gl={{ antialias: true, toneMapping: THREE.NoToneMapping }}
        /* Draws only when something changes or moves (useDemandFrames), so a
           still wall leaves the GPU idle */
        frameloop="demand"
        onPointerMissed={handleMissed}
      >
        <Suspense fallback={null}>
          <WallScene />
        </Suspense>
      </Canvas>
      <HoldSelectionBox />
      <ResizeHandles />
      <WallSideHandles />
      <SeamAngleLabel />
    </div>
  )
}
