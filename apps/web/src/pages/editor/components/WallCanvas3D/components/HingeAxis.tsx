import * as THREE from 'three'
import { colors } from '@/lib/colors'
import type { WallFace } from '@crimp-studio/wall-geometry'
import { HINGE } from '../config/hingeStyle'
import { useHingeAxis } from '../hooks/useHingeAxis'

/** A cylinder is built along Y; the hinge runs along the panel's X */
const ALONG_HINGE: [number, number, number] = [0, 0, Math.PI / 2]

interface HingeAxisProps {
  face: WallFace
}

/**
 * The edge the selected panel turns about, drawn on the panel, with an arc
 * showing which way a positive bend takes it.
 *
 * The card can only name the hinge ("bends on the floor line"), and a name is
 * not an answer to "which way is that": the root panel's hinge is the floor
 * line, which nothing else in the scene draws at all.
 *
 * The rod and its knuckles carry the answer on their own, because the arc does
 * not survive every camera: it lies in the plane the panel turns in, so a
 * camera square to the hinge, which is where the editor opens, sees it edge on.
 *
 * Rendered inside the face's group, so it rides the bend and stays on the hinge
 * without knowing the transform.
 */
export function HingeAxis({ face }: HingeAxisProps) {
  const { marker, arc, head } = useHingeAxis(face)

  return (
    <group>
      <Stroked position={[marker.centerX, 0, HINGE.axisLift]} rotation={ALONG_HINGE}>
        {(grow) => (
          <cylinderGeometry
            args={[HINGE.axisRadius + grow, HINGE.axisRadius + grow, marker.length, 12]}
          />
        )}
      </Stroked>

      {marker.ends.map((x) => (
        <Stroked key={x} position={[x, 0, HINGE.axisLift]} rotation={ALONG_HINGE}>
          {(grow) => (
            <cylinderGeometry
              args={[HINGE.pinRadius + grow, HINGE.pinRadius + grow, HINGE.pinLength + grow, 16]}
            />
          )}
        </Stroked>
      ))}

      <mesh geometry={arc.rim} raycast={() => null}>
        <meshBasicMaterial color={colors.scene.outline} side={THREE.BackSide} />
      </mesh>
      <mesh geometry={arc.core} raycast={() => null}>
        <meshBasicMaterial color={colors.scene.hinge} />
      </mesh>

      <Stroked position={head.position} quaternion={head.quaternion}>
        {(grow) => (
          <coneGeometry
            args={[HINGE.headRadius + grow, HINGE.headLength + grow * 2, 14]}
          />
        )}
      </Stroked>
    </group>
  )
}

interface StrokedProps {
  position: THREE.Vector3 | [number, number, number]
  rotation?: [number, number, number]
  quaternion?: THREE.Quaternion
  /** The shape, built once at its own size and once grown by the ink thickness */
  children: (grow: number) => React.ReactNode
}

/**
 * One marker part, drawn twice: a back-facing shell a hair larger in ink, then
 * the bright core inside it. The inverted-hull idiom the wall and the holds
 * already use, which is what keeps the marker legible on a bone panel and on a
 * charcoal one without a colour that suits neither (ADR-005).
 */
function Stroked({ position, rotation, quaternion, children }: StrokedProps) {
  const place = { position, rotation, quaternion, raycast: () => null }

  return (
    <>
      <mesh {...place}>
        {children(HINGE.inkThickness)}
        <meshBasicMaterial color={colors.scene.outline} side={THREE.BackSide} />
      </mesh>
      <mesh {...place}>
        {children(0)}
        <meshBasicMaterial color={colors.scene.hinge} />
      </mesh>
    </>
  )
}
