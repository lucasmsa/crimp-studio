import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { resolveWallSurfaces, faceNormal } from '@crimp-studio/wall-geometry'
import { useWallStore } from '@/stores/wallStore'
import { SPRING } from '@/lib/motion'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { springVector } from '../utils/cameraSpring'
import { swungDirection } from '../utils/cameraFocus'

/** Close enough to the direction asked for to stop turning, in radians */
const SETTLED_RAD = 0.005

/**
 * Turns the camera toward a selected panel that is too edge-on to work on.
 *
 * Only the direction the camera sits in: distance and the orbit target stay
 * with the framing, so the two movers cannot disagree. It turns no further than
 * it has to, which is why a mild overhang barely moves and a roof swings a long
 * way, and it gives up the moment the pointer touches the canvas. Letting go of
 * the panel puts back the direction the camera had before, and nothing else.
 *
 * Selection only, never a bend: re-aiming on every angle step turns the shot
 * into something you are riding rather than something you set.
 */
export function useSelectionSwing(target: THREE.Vector3) {
  const { camera, gl, invalidate } = useThree()
  const reduced = usePrefersReducedMotion()
  const selectedFaceId = useWallStore((state) => state.selectedFaceId)
  const cameraRequest = useWallStore((state) => state.cameraRequest)
  const aimRequest = cameraRequest?.kind === 'aimAtPanel' ? cameraRequest.id : 0

  const goal = useRef<THREE.Vector3 | null>(null)
  /** Where the camera sat before the swing, to hand back on deselect */
  const before = useRef<THREE.Vector3 | null>(null)
  /** The turn's spring velocity, zeroed whenever a new turn starts */
  const velocity = useRef(new THREE.Vector3())

  /* The hand always wins. A press that is a click rather than an orbit sets a
     new goal on release, so selecting still swings */
  useEffect(() => {
    const canvas = gl.domElement
    const release = () => {
      goal.current = null
      before.current = null
    }

    canvas.addEventListener('pointerdown', release)
    return () => canvas.removeEventListener('pointerdown', release)
  }, [gl])

  /* A reset hands the whole shot to the framing: nothing to turn toward, and
     nothing to hand back on deselect */
  useEffect(() => {
    if (cameraRequest?.kind !== 'frameWall') return
    goal.current = null
    before.current = null
  }, [cameraRequest])

  useEffect(() => {
    velocity.current.set(0, 0, 0)
    if (!selectedFaceId) {
      goal.current = before.current
      before.current = null
      invalidate()
      return
    }

    const transform = resolveWallSurfaces(useWallStore.getState().wall.faces).transforms[selectedFaceId]
    if (!transform) return

    const toCamera = camera.position.clone().sub(target).normalize()
    const swung = swungDirection(toCamera, faceNormal(transform))
    if (!swung) return

    /* Asked again for the same panel (a bend preset changes what edge-on
       means), the direction to hand back is still the one from before the
       first swing */
    before.current ??= toCamera.clone()
    goal.current = swung
    /* This effect can land after the frame the selection itself asked for */
    invalidate()
  }, [selectedFaceId, camera, target, aimRequest, invalidate])

  useFrame((state, delta) => {
    const to = goal.current
    if (!to) return

    const offset = camera.position.clone().sub(target)
    const distance = offset.length()
    const turned = offset.normalize()
    if (reduced) turned.copy(to)
    else {
      springVector(turned, velocity.current, to, SPRING.camera, delta)
      turned.normalize()
    }

    camera.position.copy(target).addScaledVector(turned, distance)
    camera.lookAt(target)

    if (turned.angleTo(to) < SETTLED_RAD) goal.current = null
    else state.invalidate()
  })
}
