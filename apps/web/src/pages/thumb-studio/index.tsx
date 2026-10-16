import { Suspense } from 'react'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { ThumbScene } from './components/ThumbScene'
import { useThumbShot } from './hooks/useThumbShot'

/* Four times the largest baked file (a 384px 3x tile), so every size is a
   supersampled downscale rather than a render at its own resolution */
const CANVAS_PX = 1536

/**
 * Development only: draws one hold the way the editor does, for
 * tools/thumbs/capture.mjs to bake into the hold card's pictures.
 */
export function ThumbStudioPage() {
  const shot = useThumbShot()
  if (!shot) return <p data-testid="thumb-studio-empty">?type=jug&variant=ch1_xs</p>

  return (
    <div style={{ width: CANVAS_PX, height: CANVAS_PX }} data-testid="thumb-studio">
      <Canvas
        orthographic
        dpr={1}
        camera={{ near: 0.01, far: 20 }}
        shadows={{ type: THREE.PCFSoftShadowMap }}
        gl={{ antialias: true, toneMapping: THREE.NoToneMapping, preserveDrawingBuffer: true }}
      >
        <Suspense fallback={null}>
          <ThumbScene shot={shot} canvasPx={CANVAS_PX} />
        </Suspense>
      </Canvas>
    </div>
  )
}

export default ThumbStudioPage
