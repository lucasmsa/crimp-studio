import * as THREE from 'three'
import { invalidate } from '@react-three/fiber'
import { EMPTY_WALL_GLOW } from '../config/emptyWallGlowConfig'
import { EMPTY_WALL_GLOW_UNIFORMS as U } from '../utils/emptyWallGlowShader'
import { advanceFade, BOLT_PITCH_M, nearestBolt } from '../utils/emptyWallGlow'

const FULL_RADIUS = EMPTY_WALL_GLOW.radiusBolts * BOLT_PITCH_M
/** Parks the target bolt off the wall when there is no pointer to aim it */
const FAR = 1e6

interface Fade {
  value: number
  target: number
  durationMs: number
}

/**
 * Owns the glow's fades and writes the shared uniforms. Lives outside React so
 * aiming and fading never re-render the wall; a frame loop runs only while a
 * fade is in flight, so a still wall costs nothing.
 */
function createEmptyWallGlowDriver() {
  const glow: Fade = { value: 0, target: 0, durationMs: EMPTY_WALL_GLOW.fadeMs }
  const radius: Fade = { value: 1, target: 1, durationMs: EMPTY_WALL_GLOW.touch.growMs }
  let ring = 0
  let reduced = false
  let frame: number | null = null
  let last = 0

  const write = () => {
    U.uGlowStrength.value = glow.value
    U.uGlowRadius.value = radius.value * FULL_RADIUS
    U.uRingStrength.value = glow.value * ring
    /* Uniforms change nothing React can see, so the canvas is asked to draw */
    invalidate()
  }

  function tick(now: number) {
    const delta = now - last
    last = now
    glow.value = advanceFade(glow.value, glow.target, delta, glow.durationMs, reduced)
    radius.value = advanceFade(radius.value, radius.target, delta, radius.durationMs, reduced)
    write()
    frame = glow.value === glow.target && radius.value === radius.target ? null : requestAnimationFrame(tick)
  }

  function run() {
    if (frame !== null) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  function fadeTo(target: number, durationMs: number) {
    glow.target = target
    glow.durationMs = durationMs
    run()
  }

  return {
    setReduced(value: boolean) {
      reduced = value
    },
    setRingRadius(metres: number) {
      U.uRingRadius.value = metres
    },
    fadeTo,
    /** Points the glow and ring at a spot on a panel, from that panel's mesh */
    aim(point: THREE.Vector3, mesh: THREE.Object3D) {
      const quaternion = mesh.getWorldQuaternion(new THREE.Quaternion())
      U.uGlowCenter.value.copy(point)
      U.uRingCenter.value.copy(point)
      U.uRingAxisX.value.set(1, 0, 0).applyQuaternion(quaternion)
      U.uRingAxisY.value.set(0, 1, 0).applyQuaternion(quaternion)
      const local = mesh.worldToLocal(point.clone())
      const bolt = nearestBolt(local.x, local.y)
      U.uTargetBolt.value.copy(mesh.localToWorld(new THREE.Vector3(bolt.x, bolt.y, 0)))
      ring = 1
      radius.value = 1
      radius.target = 1
      write()
      fadeTo(1, EMPTY_WALL_GLOW.fadeMs)
    },
    /** The touch cue: no ring, the reach grows from a centre point */
    growFrom(center: THREE.Vector3) {
      U.uGlowCenter.value.copy(center)
      U.uTargetBolt.value.set(FAR, FAR, FAR)
      ring = 0
      radius.value = 0
      radius.target = 1
      radius.durationMs = EMPTY_WALL_GLOW.touch.growMs
      fadeTo(1, EMPTY_WALL_GLOW.fadeMs)
    },
    stop() {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = null
      glow.value = glow.target = 0
      write()
    },
  }
}

export const emptyWallGlowDriver = createEmptyWallGlowDriver()
