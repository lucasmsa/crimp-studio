import * as THREE from 'three'
import type { GenHold } from '@crimp-studio/route-gen'
import { NEXT_HOLD_RING } from '../config/climberConfig'

/** Lays the ring flat on the panel round a hold, a little off it */
export function layRingOn(ring: THREE.Object3D, { position, panelAngleDeg, panelTurnDeg = 0 }: GenHold): void {
  ring.position.set(...position).multiplyScalar(0.01)
  ring.rotation.set(THREE.MathUtils.degToRad(panelAngleDeg), THREE.MathUtils.degToRad(panelTurnDeg), 0, 'YXZ')
  ring.translateZ(NEXT_HOLD_RING.outCm / 100)
}
