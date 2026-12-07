import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useWallStore, type Wall } from '@/stores/wallStore'
import { CAMERA } from '../constants/editor3d'
import { SPRING, stepSpring } from '@/lib/motion'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { springVector } from '../utils/cameraSpring'
import { CM_TO_M } from '@crimp-studio/wall-geometry'
import { computeFaceTransforms } from '@crimp-studio/wall-geometry'
import { computeWallProfile } from '../utils/faceProfile'
import { wallCenteringOffset } from '../utils/wallCentering'
import { useSelectionSwing } from './useSelectionSwing'

/** Room to leave around the profile once it is framed */
const FIT_MARGIN = 1.15
/** Close enough to stop chasing and hand the camera back */
const SETTLED = 0.01

/** How much closer than the fit the camera may sit before the wall is cropped */
const DISTANCE_SLACK = 0.15
/** How far off the profile's centre the orbit target may sit, in metres */
const TARGET_SLACK = 0.6
/** Where Reset view looks from: in front of the wall, level with it */
const STRAIGHT_ON = new THREE.Vector3(0, 0, 1)
/** Profile changes smaller than this do not count as a new shape, in cm */
const SHAPE_STEP_CM = 5

/**
 * Everything that moves the editor's camera, and the orbit target it hands to
 * OrbitControls. The two movers own different halves of the shot: framing sets
 * the target and how far back the camera sits, the swing sets which direction it
 * sits in, so neither can undo the other.
 */
export function useEditorCamera(): THREE.Vector3 {
  const target = useProfileFraming()
  useSelectionSwing(target)

  return target
}

/**
 * Frames the whole profile and follows it when it changes shape. Bending trades
 * height for depth, so the framing comes from the profile's real extents rather
 * than the plywood size; framing on the sheet size walks a roof out of view.
 *
 * The refit only runs while the wall is actually changing shape. Chasing every
 * frame would fight the user's own orbit and zoom.
 */
export function useProfileFraming(): THREE.Vector3 {
  const { camera, get, gl, invalidate } = useThree()
  const reduced = usePrefersReducedMotion()
  const faces = useWallStore((state) => state.wall.faces)
  const width = useWallStore((state) => state.wall.width)
  const height = useWallStore((state) => state.wall.height)

  /* Mutated in the frame loop and handed to OrbitControls as its orbit
     target, so it has to be one stable object rather than a ref read at render */
  const target = useMemo(() => new THREE.Vector3(0, 0, 0), [])
  const lastShape = useRef('')
  const refitting = useRef(true)
  /** Set by a reset: the framing also turns the camera back to straight on */
  const straighten = useRef(false)
  /* Spring velocities, carried between frames and zeroed whenever a move
     starts or is taken over, so a new move never inherits an old one's speed */
  const motion = useRef<CameraMotion>({
    target: new THREE.Vector3(),
    direction: new THREE.Vector3(),
    distance: 0,
  })
  const cameraRequest = useWallStore((state) => state.cameraRequest)

  useEffect(() => {
    if (cameraRequest?.kind !== 'frameWall') return
    refitting.current = true
    straighten.current = true
    stopMotion(motion.current)
    /* This effect can land after the frame the request itself asked for */
    invalidate()
  }, [cameraRequest, invalidate])

  /* A wall that grew re-centres on its new size, which moves everything in the
     scene at once; the camera moves with it in the same commit, before the
     frame is drawn, so the view stays where it was and the framing then eases
     to the new wall if it no longer fits (ADR-020) */
  useLayoutEffect(() => {
    if (cameraRequest?.kind !== 'shift' || !cameraRequest.offset) return
    const offset = new THREE.Vector3(...cameraRequest.offset)
    camera.position.add(offset)
    const controls = orbitTarget(get())
    if (controls) {
      controls.add(offset)
      target.copy(controls)
    } else target.add(offset)
    invalidate()
  }, [cameraRequest, camera, get, target, invalidate])

  /* The hand always wins, as it does for the swing: a press or a wheel during a
     refit or a reset hands the camera straight back */
  useEffect(() => {
    const canvas = gl.domElement
    const release = () => {
      refitting.current = false
      straighten.current = false
      stopMotion(motion.current)
    }

    canvas.addEventListener('pointerdown', release)
    canvas.addEventListener('wheel', release, { passive: true })
    return () => {
      canvas.removeEventListener('pointerdown', release)
      canvas.removeEventListener('wheel', release)
    }
  }, [gl])

  const framing = useMemo(() => profileFraming(faces, width, height), [faces, width, height])

  useFrame((state, delta) => {
    /* OrbitControls keeps its own copy of the target and a pan moves it, so
       the framing starts from wherever the controls are looking and hands its
       result back, or a reset would leave the camera aimed at a panned point */
    const controls = orbitTarget(get())
    if (controls) target.copy(controls)
    const { center, shape } = framing
    /* Read each frame, since a resize or a phone turned sideways changes it */
    const distance = fitDistance(framing, camera instanceof THREE.PerspectiveCamera ? camera.aspect : 1)
    /* A new shape only re-frames when it no longer fits the shot. Chasing every
       angle step slid the whole scene under the pointer, and the zoom you set by
       hand is yours to keep: the camera moves when the wall would be cropped or
       has wandered off centre, not because it changed. */
    if (shape !== lastShape.current) {
      lastShape.current = shape
      const cropped = camera.position.distanceTo(target) < distance * (1 - DISTANCE_SLACK)
      if (cropped || target.distanceTo(center) > TARGET_SLACK) {
        if (!refitting.current) stopMotion(motion.current)
        refitting.current = true
      }
    }
    if (!refitting.current) return

    /* Offset taken before the target moves, so the camera travels with it */
    const offset = camera.position.clone().sub(target)
    const direction = offset.clone().normalize()
    const sprung = { value: offset.length(), velocity: motion.current.distance }

    if (reduced) {
      target.copy(center)
      sprung.value = distance
      if (straighten.current) direction.copy(STRAIGHT_ON)
    } else {
      springVector(target, motion.current.target, center, SPRING.camera, delta)
      stepSpring(sprung, distance, SPRING.camera, delta)
      motion.current.distance = sprung.velocity
      if (straighten.current) {
        springVector(direction, motion.current.direction, STRAIGHT_ON, SPRING.camera, delta)
        direction.normalize()
      }
    }

    camera.position.copy(target).addScaledVector(direction, sprung.value)
    camera.lookAt(target)
    controls?.copy(target)

    if (
      target.distanceTo(center) < SETTLED &&
      Math.abs(sprung.value - distance) < SETTLED &&
      (!straighten.current || direction.angleTo(STRAIGHT_ON) < SETTLED)
    ) {
      refitting.current = false
      straighten.current = false
      stopMotion(motion.current)
      return
    }
    state.invalidate()
  })

  return target
}

interface CameraMotion {
  target: THREE.Vector3
  direction: THREE.Vector3
  distance: number
}

function stopMotion(motion: CameraMotion) {
  motion.target.set(0, 0, 0)
  motion.direction.set(0, 0, 0)
  motion.distance = 0
}

/** The orbit controls' own target, when there are controls that have one */
function orbitTarget(state: { controls: unknown }): THREE.Vector3 | null {
  const controls = state.controls as { target?: unknown } | null
  return controls?.target instanceof THREE.Vector3 ? controls.target : null
}

/** Where the camera looks and how far back it needs to sit to see the whole profile */
function profileFraming(faces: Wall['faces'], width: number, height: number) {
  const profile = computeWallProfile(faces, computeFaceTransforms(faces))
  const { min, max } = profile.boundsCm
  const heightM = (max[1] - min[1]) * CM_TO_M
  const depthM = (max[2] - min[2]) * CM_TO_M
  const widthM = (max[0] - min[0]) * CM_TO_M
  const center = new THREE.Vector3(
    (min[0] + max[0]) * CM_TO_M / 2,
    (min[1] + max[1]) * CM_TO_M / 2,
    (min[2] + max[2]) * CM_TO_M / 2,
  ).add(wallCenteringOffset(width, height))
  return { center, widthM, heightM, depthM, shape: [...min, ...max].map(quantise).join(',') }
}

/**
 * How far back the camera sits to see the whole profile. The vertical field
 * of view is fixed, so on a portrait screen the horizontal one is narrower and
 * the width is what has to fit.
 */
function fitDistance(
  { widthM, heightM, depthM }: { widthM: number; heightM: number; depthM: number },
  aspect: number,
): number {
  const halfVertical = THREE.MathUtils.degToRad(CAMERA.FOV) / 2
  const halfHorizontal = Math.atan(Math.tan(halfVertical) * Math.min(1, aspect))
  const tall = Math.max(heightM, depthM) / (2 * Math.tan(halfVertical))
  const wide = Math.max(widthM, depthM) / (2 * Math.tan(halfHorizontal))
  return Math.max(tall, wide) * FIT_MARGIN + depthM / 2
}

function quantise(cm: number): number {
  return Math.round(cm / SHAPE_STEP_CM)
}
