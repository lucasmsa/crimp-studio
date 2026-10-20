import { useCallback, useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { CM_TO_M, seatedFootprintRadius } from '@crimp-studio/wall-geometry'
import { useWallStore } from '@/stores/wallStore'
import type { WallState } from '@/stores/wallStore'
import { useSelectionRectangleStore } from '@/stores/selectionRectangle'
import { gestureInProgress } from '@/stores/utils/gestureInProgress'
import { planFittedFacetPlacement, planHoldPlacement } from '@/stores/utils/holdPlacement'
import { DEFAULT_HOLD_SIZE } from '../config/holdGeometryConfig'
import { facetUnderPointer, placesOnFacets } from '../utils/facetHit'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { deviceHasNoHover } from '@/lib/rive/moments'
import { useEditorLoading } from '../../../hooks/useEditorLoading'
import { PLACEMENT_GLOW } from '../config/placementGlowConfig'
import { landingRingRadius, placementFootprint, showsEmptyWallGlow, showsPlacementGlow } from '../utils/placementGlow'
import { placementGlowDriver as driver } from './placementGlowDriver'

const emptyWallCue = (state: WallState) => showsEmptyWallGlow(state.wall.holds.length, state.editorMode)
const armedVariantOf = (state: WallState) => state.variantByType[state.selectedHoldType]
const ringRadiusOf = (state: WallState) => landingRingRadius(state.selectedHoldType, armedVariantOf(state))

/** The pointer as the glow last saw it: on which panel, where, and with what in front */
interface PointerOnWall {
  kind: 'panel'
  point: THREE.Vector3
  mesh: THREE.Object3D
  faceId: string
  pointerHeld: boolean
  overHold: boolean
}

/** The pointer over a hold, which may be a volume whose facet takes the click */
interface PointerOnHold {
  kind: 'hold'
  holdId: string
  ray: THREE.Ray
  hitArea: THREE.Object3D
  pointerHeld: boolean
}

/** Whether the empty-wall touch cue may play right now */
export function useEmptyWallGlowVisible(): boolean {
  return useWallStore(emptyWallCue)
}

/**
 * Puts the glow where the pointer is and the ring where a click would land,
 * red where the wall would refuse it, or lets both go when a click would not
 * place a hold at all
 */
function aimAt(pointer: PointerOnWall) {
  const state = useWallStore.getState()
  const shows = showsPlacementGlow({
    mode: state.editorMode,
    selectedHoldIds: state.selectedHoldIds,
    placedHoldId: state.placedHoldId,
    faceId: pointer.faceId,
    pointerHeld: pointer.pointerHeld,
    gestureInProgress: gestureInProgress(state) || useSelectionRectangleStore.getState().rectangle !== null,
    overHold: pointer.overHold,
  })
  const local = pointer.mesh.worldToLocal(pointer.point.clone())
  const plan = shows
    ? planHoldPlacement(state.wall, pointer.faceId, local.x / CM_TO_M, local.y / CM_TO_M, placementFootprint(state.selectedHoldType, armedVariantOf(state)))
    : null
  if (!plan) {
    driver.fadeTo(0, PLACEMENT_GLOW.fadeMs)
    return
  }

  const center = pointer.mesh.localToWorld(new THREE.Vector3(plan.u * CM_TO_M, plan.v * CM_TO_M, local.z))
  driver.aim(pointer.point, pointer.mesh, { center, refused: !plan.fits })
}

/**
 * Over a volume whose facet would take the click, the ring lies on that facet
 * where the hold would land, red where it has no room (ADR-018). Over any
 * other hold the click would pick the hold, so the glow lets go. True when a
 * facet took it.
 */
function aimAtHold(pointer: PointerOnHold): boolean {
  const state = useWallStore.getState()
  const volume = state.wall.holds.find((hold) => hold.id === pointer.holdId)
  const placing = !pointer.pointerHeld && placesOnFacets(state) &&
    !gestureInProgress(state) && useSelectionRectangleStore.getState().rectangle === null
  const hit = placing ? facetUnderPointer(volume, pointer.ray, pointer.hitArea) : null
  /* The ring shows the size the hold would take there, smaller on a face too small for it (ADR-019) */
  const footprintAt = (size: number) => placementFootprint(state.selectedHoldType, armedVariantOf(state), size)
  const plan = hit && volume
    ? planFittedFacetPlacement(state.wall, volume.id, hit.index, hit.u, hit.v, footprintAt, DEFAULT_HOLD_SIZE)
    : null
  if (!hit || !plan) {
    driver.fadeTo(0, PLACEMENT_GLOW.fadeMs)
    return false
  }

  const center = new THREE.Vector3(plan.u * CM_TO_M, plan.v * CM_TO_M, 0).applyQuaternion(hit.frame.quaternion).add(hit.frame.origin)
  driver.aimFacet(hit, { center, refused: !plan.fits, radius: seatedFootprintRadius(plan.collisionBox) * CM_TO_M })
  return true
}

function aimAtPointer(pointer: PointerOnWall | PointerOnHold) {
  if (pointer.kind === 'panel') aimAt(pointer)
  else aimAtHold(pointer)
}

/**
 * The pointer glow while Place Holds is armed: T-nuts near the pointer darken
 * and a dashed ring marks where the next hold lands, in ink where it fits and
 * red where the click would be refused. Reads the store at event time and
 * through subscriptions, not selectors, so it never re-renders the wall. It
 * never handles a click.
 */
export function usePlacementGlow(faceIdOfMesh: (object: THREE.Object3D) => string | null) {
  const reduced = usePrefersReducedMotion()
  const wallRef = useRef<THREE.Group>(null)
  const lastPointer = useRef<PointerOnWall | PointerOnHold | null>(null)

  useEffect(() => driver.setReduced(reduced), [reduced])

  useEffect(() => {
    driver.setRingRadius(ringRadiusOf(useWallStore.getState()))
    const unsubscribe = useWallStore.subscribe((state, previous) => {
      if (ringRadiusOf(state) !== ringRadiusOf(previous)) driver.setRingRadius(ringRadiusOf(state))
      /* A hold that just landed sits under the pointer, which only the next
         move can see; anything else (tool, type, selection) re-reads in place */
      if (state.wall.holds !== previous.wall.holds) {
        lastPointer.current = null
        driver.fadeTo(0, PLACEMENT_GLOW.fadeMs)
      } else if (lastPointer.current) {
        aimAtPointer(lastPointer.current)
      }
    })
    return () => {
      unsubscribe()
      driver.stop()
    }
  }, [])

  const onPointerMove = useCallback((e: ThreeEvent<PointerEvent>) => {
    if (e.pointerType === 'touch') return
    const faceId = faceIdOfMesh(e.object)
    const nearest = e.intersections[0]?.object
    /* Whatever is nearer, a panel or a hold, answers this move from its own handler */
    if (!faceId || (nearest && nearest !== e.object)) return

    lastPointer.current = {
      kind: 'panel',
      point: e.point.clone(),
      mesh: e.object,
      faceId,
      pointerHeld: e.nativeEvent.buttons !== 0,
      overHold: false,
    }
    aimAt(lastPointer.current)
  }, [faceIdOfMesh])

  const onPointerLeave = useCallback(() => {
    lastPointer.current = null
    driver.fadeTo(0, PLACEMENT_GLOW.fadeMs)
  }, [])

  /* A hold's hit area: a volume's facet may take the ring, anything else hides it */
  const onHoldAim = useCallback((holdId: string) => (e: ThreeEvent<PointerEvent>): boolean => {
    if (e.pointerType === 'touch') return false
    const nearest = e.intersections[0]?.object
    if (nearest && nearest !== e.object) return false

    lastPointer.current = { kind: 'hold', holdId, ray: e.ray.clone(), hitArea: e.object, pointerHeld: e.nativeEvent.buttons !== 0 }
    return aimAtHold(lastPointer.current)
  }, [])

  /* Leaving a hold for a panel, the panel has already aimed the ring, or will */
  const onHoldAimEnd = useCallback(() => {
    if (lastPointer.current?.kind !== 'hold') return
    lastPointer.current = null
    driver.fadeTo(0, PLACEMENT_GLOW.fadeMs)
  }, [])

  return { wallRef, onPointerMove, onPointerLeave, onHoldAim, onHoldAimEnd }
}

/**
 * Where nothing can hover, the glow grows once from the wall's centre after
 * the editor has loaded, holds and fades, so the cue is not lost on touch.
 */
export function useEmptyWallTouchCue(wallRef: React.RefObject<THREE.Group | null>) {
  const visible = useEmptyWallGlowVisible()
  const { gone: loaded } = useEditorLoading()
  const played = useRef(false)

  useEffect(() => {
    if (!visible || !loaded || played.current || !deviceHasNoHover() || !wallRef.current) return
    played.current = true
    driver.growFrom(new THREE.Box3().setFromObject(wallRef.current).getCenter(new THREE.Vector3()))
    const timer = setTimeout(
      () => driver.fadeTo(0, PLACEMENT_GLOW.touch.fadeMs),
      PLACEMENT_GLOW.touch.growMs + PLACEMENT_GLOW.touch.holdMs,
    )
    return () => clearTimeout(timer)
  }, [visible, loaded, wallRef])
}
