import * as THREE from 'three'
import { getHatchTexture } from '../utils/hatchTexture'
import { SEAM_LIFT } from '../config/seamStyle'

/** How much of the panel the hatching covers, so the plywood still reads through it */
const HATCH_OPACITY = 0.55

interface HatchFillProps {
  shape: THREE.Shape
  color: string
}

/** Diagonal hatching laid on a panel's surface: plywood that is about to leave the wall */
export function HatchFill({ shape, color }: HatchFillProps) {
  return (
    <mesh position-z={SEAM_LIFT} raycast={() => null}>
      <shapeGeometry args={[shape]} />
      <meshBasicMaterial
        map={getHatchTexture()}
        color={color}
        transparent
        opacity={HATCH_OPACITY}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}
