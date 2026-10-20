import * as THREE from 'three'
import { invalidate } from '@react-three/fiber'
import { PLACEMENT_GLOW } from '../config/placementGlowConfig'
import { PLACEMENT_GLOW_UNIFORMS as U } from '../utils/placementGlowShader'
import { FACET_CUE_UNIFORMS as F } from '../utils/facetCueShader'
import { advanceFade, BOLT_PITCH_M, nearestBolt } from '../utils/placementGlow'
import { CM_TO_M, type Point2 } from '@crimp-studio/wall-geometry'

const INK = new THREE.Color(PLACEMENT_GLOW.ink)
const REFUSED = new THREE.Color(PLACEMENT_GLOW.refused).lerp(INK, PLACEMENT_GLOW.refusedInk)

/** Where the next hold would land, and whether the wall would take it there */
export interface LandingRing {
  center: THREE.Vector3
  refused: boolean
  /** The ring's radius in metres where the hold lands at another size than the armed one */
  radius?: number
}

/** A volume facet in the world: its frame and its flat part, cm in that frame */
export interface FacetTarget {
  frame: { origin: THREE.Vector3; quaternion: THREE.Quaternion }
  polygon: readonly Point2[]
}

const FULL_RADIUS = PLACEMENT_GLOW.radiusBolts * BOLT_PITCH_M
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
function createPlacementGlowDriver() {
  const glow: Fade = { value: 0, target: 0, durationMs: PLACEMENT_GLOW.fadeMs }
  const radius: Fade = { value: 1, target: 1, durationMs: PLACEMENT_GLOW.touch.growMs }
  let ring = 0
  /* The armed hold's ring; a facet too small for it shows a smaller one */
  let armedRingRadius = 0
  /* The wall's T-nuts answer a pointer on a panel, not one on a volume */
  let bolts = 1
  let facet = 0
  let reduced = false
  let frame: number | null = null
  let last = 0

  const write = () => {
    U.uGlowStrength.value = glow.value * bolts
    U.uGlowRadius.value = radius.value * FULL_RADIUS
    U.uRingStrength.value = glow.value * ring
    F.uFacetStrength.value = glow.value * facet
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
      armedRingRadius = metres
      U.uRingRadius.value = metres
    },
    fadeTo,
    /**
     * Points the glow at the pointer on a panel, from that panel's mesh, and
     * the ring at where the hold would land, inked or red by whether it fits
     */
    aim(point: THREE.Vector3, mesh: THREE.Object3D, landing: LandingRing) {
      const quaternion = mesh.getWorldQuaternion(new THREE.Quaternion())
      U.uGlowCenter.value.copy(point)
      U.uRingCenter.value.copy(landing.center)
      U.uRingRadius.value = landing.radius ?? armedRingRadius
      U.uRingColor.value.copy(landing.refused ? REFUSED : INK)
      U.uRingAxisX.value.set(1, 0, 0).applyQuaternion(quaternion)
      U.uRingAxisY.value.set(0, 1, 0).applyQuaternion(quaternion)
      const local = mesh.worldToLocal(point.clone())
      const bolt = nearestBolt(local.x, local.y)
      U.uTargetBolt.value.copy(mesh.localToWorld(new THREE.Vector3(bolt.x, bolt.y, 0)))
      ring = 1
      bolts = 1
      facet = 0
      radius.value = 1
      radius.target = 1
      write()
      fadeTo(1, PLACEMENT_GLOW.fadeMs)
    },
    /**
     * Points the ring at where the hold would land on a volume's facet, laid
     * in the facet's plane, and outlines the facet's flat part (ADR-018).
     * The wall's T-nuts stay as they are.
     */
    aimFacet(target: FacetTarget, landing: LandingRing) {
      const { origin, quaternion } = target.frame
      U.uRingCenter.value.copy(landing.center)
      U.uRingRadius.value = landing.radius ?? armedRingRadius
      U.uRingColor.value.copy(landing.refused ? REFUSED : INK)
      U.uRingAxisX.value.set(1, 0, 0).applyQuaternion(quaternion)
      U.uRingAxisY.value.set(0, 1, 0).applyQuaternion(quaternion)
      F.uFacetOrigin.value.copy(origin)
      F.uFacetAxisX.value.copy(U.uRingAxisX.value)
      F.uFacetAxisY.value.copy(U.uRingAxisY.value)
      F.uFacetNormal.value.set(0, 0, 1).applyQuaternion(quaternion)
      const corners = target.polygon.slice(0, F.uFacetCorners.value.length)
      corners.forEach(([u, v], i) => F.uFacetCorners.value[i].set(u * CM_TO_M, v * CM_TO_M))
      F.uFacetCount.value = corners.length
      ring = 1
      bolts = 0
      facet = 1
      radius.value = 1
      radius.target = 1
      write()
      fadeTo(1, PLACEMENT_GLOW.fadeMs)
    },
    /** The touch cue: no ring, the reach grows from a centre point */
    growFrom(center: THREE.Vector3) {
      U.uGlowCenter.value.copy(center)
      U.uTargetBolt.value.set(FAR, FAR, FAR)
      ring = 0
      bolts = 1
      facet = 0
      radius.value = 0
      radius.target = 1
      radius.durationMs = PLACEMENT_GLOW.touch.growMs
      fadeTo(1, PLACEMENT_GLOW.fadeMs)
    },
    stop() {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = null
      glow.value = glow.target = 0
      write()
    },
  }
}

export const placementGlowDriver = createPlacementGlowDriver()
