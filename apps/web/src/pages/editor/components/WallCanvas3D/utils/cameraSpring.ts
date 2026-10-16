import type * as THREE from 'three'
import { stepSpring, type SpringConfig } from '@/lib/motion'

const AXES = ['x', 'y', 'z'] as const

/** Springs a vector toward a goal, one axis at a time, carrying its velocity between frames */
export function springVector(
  value: THREE.Vector3,
  velocity: THREE.Vector3,
  goal: THREE.Vector3,
  spring: SpringConfig,
  deltaSeconds: number,
): void {
  for (const axis of AXES) {
    const state = { value: value[axis], velocity: velocity[axis] }
    stepSpring(state, goal[axis], spring, deltaSeconds)
    value[axis] = state.value
    velocity[axis] = state.velocity
  }
}
