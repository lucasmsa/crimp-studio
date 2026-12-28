import { useDeferredValue } from 'react'
import { colors } from '@/lib/colors'
import { NEXT_HOLD_RING, type ClimberLook } from '../../config/climberConfig'
import { useClimberFigure } from '../../hooks/useClimberFigure'
import type { Climb } from '../../hooks/useClimb'

const { radius, tube, inkTube } = NEXT_HOLD_RING

export function Climber3D({ climb, look }: { climb: Climb; look: ClimberLook }) {
  /* The climber on the wall stays until the next one has loaded */
  const { figure, ring } = useClimberFigure(climb, useDeferredValue(look))
  return (
    <>
      <primitive object={figure} />
      <group ref={ring} visible={false} scale={0.01}>
        <mesh raycast={() => null}>
          <torusGeometry args={[radius, inkTube, 12, 48]} />
          <meshBasicMaterial color={colors.problem.ink} />
        </mesh>
        <mesh raycast={() => null} position-z={tube}>
          <torusGeometry args={[radius, tube, 12, 48]} />
          <meshBasicMaterial color={colors.problem.nextHold} />
        </mesh>
      </group>
    </>
  )
}
