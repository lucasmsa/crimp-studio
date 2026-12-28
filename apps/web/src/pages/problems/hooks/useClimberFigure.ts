import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { frameAt } from '@crimp-studio/route-gen'
import { CLIMBER_BODIES, CLIMBER_FIGURE, NEXT_HOLD_RING, type ClimberLook } from '../config/climberConfig'
import { buildClimberFigure } from '../utils/climberFigure'
import { buildHumanFigure } from '../utils/humanFigure'
import type { Climb } from './useClimb'

/** Draws the climber at the climb's current moment and rings the hold its next hand goes to */
export function useClimberFigure({ motion, phase, advance }: Climb, look: ClimberLook) {
  const { scene: mannequin } = useGLTF(CLIMBER_FIGURE.path)
  const { scene: body } = useGLTF(look === 'mannequin' ? CLIMBER_FIGURE.path : CLIMBER_BODIES[look])
  const figure = useMemo(() => look === 'mannequin' ? buildClimberFigure(mannequin) : buildHumanFigure(body, mannequin), [look, mannequin, body])
  const ring = useRef<THREE.Group>(null)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => () => figure.dispose(), [figure])
  useEffect(() => invalidate(), [motion, phase, figure, invalidate])

  useFrame((_, delta) => {
    const frame = frameAt(motion, advance(delta))
    figure.pose(frame, motion.climber)
    if (ring.current) {
      ring.current.visible = phase !== 'waiting' && frame.next !== null
      if (frame.next) {
        const tilt = THREE.MathUtils.degToRad(frame.next.panelAngleDeg)
        ring.current.position.set(...frame.next.position).multiplyScalar(0.01)
        ring.current.rotation.x = tilt
        ring.current.translateZ(NEXT_HOLD_RING.outCm / 100)
      }
    }
    if (phase === 'climbing') invalidate()
  })

  return { figure: figure.root, ring }
}

useGLTF.preload(CLIMBER_FIGURE.path)
