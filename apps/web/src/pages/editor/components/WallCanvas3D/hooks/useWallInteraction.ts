import { useRef, useCallback, useEffect } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { invalidate, useFrame, useThree } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'
import { faceBendIsLocked } from '@/stores/utils/faceStructureIsLocked'
import { CM_TO_M } from '@crimp-studio/wall-geometry'
import { resolveWallTap } from '../utils/wallGesture'
import { BEND_AFFORDANCES } from '../../../config/bendAffordances'
import type { BendDrag } from '../utils/bendDrag'
import { beginBendDrag, bendDragAngle } from '../utils/bendDrag'
import { useHoldBoxSelection } from './useHoldBoxSelection'
import { KEYBOARD_SHORTCUTS } from '../constants/editor3d'
import { homeFaceId } from '@/stores/utils/holdMounts'
import { facetOnWallUnderRay, facetUnderPointer, placesOnFacets } from '../utils/facetHit'
import { riderAt } from '../utils/seatedHolds'

/** A press that moves further or lasts longer than this is a drag, not a tap */
const TAP_SLOP_PX = 6
const TAP_MS = 400

interface PointerDown {
  clientX: number
  clientY: number
  time: number
  faceId: string
  u: number
  v: number
  bend: BendDrag | null
  /** A press on a volume's facet: a tap bolts a hold there, a drag carries the volume */
  facet?: { volumeId: string; index: number; u: number; v: number }
}

/**
 * Handles all wall + hold interaction logic:
 * - Tap a face to focus it, tap again inside it to place a hold
 * - Click hold to select
 * - Drag hold to reposition, stopping wherever it no longer fits
 *
 * Taps resolve on pointerup rather than pointerdown so that orbiting the
 * camera from the wall does not drop a hold on the way past.
 *
 * Drag uses useFrame for buttery-smooth tracking every render frame,
 * plus a window-level pointerup so the drag ends even if the mouse
 * leaves the canvas entirely.
 */
export function useWallInteraction() {
  const faceMeshes = useRef(new Map<string, THREE.Mesh>())
  const selection = useHoldBoxSelection(faceMeshes)
  const dragPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0))
  const draggingHoldIdRef = useRef<string | null>(null)
  /** The face a seam is being drawn on, while a blade or trim drag is in progress */
  const drawingOnFaceRef = useRef<string | null>(null)
  /** The panel being turned by hand, once the press has moved far enough to be a drag */
  const bendDragRef = useRef<BendDrag | null>(null)
  const bendGestureIdRef = useRef<string | undefined>(undefined)
  const pointerNDC = useRef(new THREE.Vector2(9999, 9999))
  const pointerClientY = useRef(0)
  const isDraggingRef = useRef(false)
  const pointerDownRef = useRef<PointerDown | null>(null)
  const activePointerIdRef = useRef<number | null>(null)
  const orbitLockRef = useRef<{ controls: { enabled: boolean }; wasEnabled: boolean } | null>(null)

  const { camera, gl, get } = useThree()

  const lockOrbit = useCallback(() => {
    if (orbitLockRef.current) return
    const controls = get().controls
    if (controls && 'enabled' in controls && typeof controls.enabled === 'boolean') {
      orbitLockRef.current = { controls: controls as { enabled: boolean }, wasEnabled: controls.enabled }
      controls.enabled = false
    }
    isDraggingRef.current = true
  }, [get])

  const finishGesture = useCallback(() => {
    if (orbitLockRef.current) {
      orbitLockRef.current.controls.enabled = orbitLockRef.current.wasEnabled
      orbitLockRef.current = null
    }
    pointerDownRef.current = null
    activePointerIdRef.current = null
    draggingHoldIdRef.current = null
    drawingOnFaceRef.current = null
    bendDragRef.current = null
    bendGestureIdRef.current = undefined
    isDraggingRef.current = false
    document.body.style.cursor = 'default'
  }, [])

  useEffect(() => useWallStore.subscribe((state, previous) => {
    /* History or a loaded wall can replace the panel between pointer events.
       Only this gesture's own writes are allowed to keep its pointer active. */
    if (pointerDownRef.current?.bend && state.wall.faces !== previous.wall.faces &&
        (state.lastEdit === previous.lastEdit || state.lastEdit?.gestureId !== bendGestureIdRef.current)) {
      finishGesture()
    }
  }), [finishGesture])

  const registerFaceMesh = useCallback(
    (faceId: string) => (mesh: THREE.Mesh | null) => {
      if (mesh) faceMeshes.current.set(faceId, mesh)
      else faceMeshes.current.delete(faceId)
    },
    [],
  )

  /** The face a mesh draws, or null for anything that is not a panel */
  const faceIdOfMesh = useCallback((object: THREE.Object3D): string | null => {
    for (const [faceId, mesh] of faceMeshes.current) {
      if (mesh === object) return faceId
    }
    return null
  }, [])

  /* The mesh is built in its face's own frame, so its local coordinates are
     the face's, in metres */
  const worldToFaceCoords = useCallback((faceId: string, worldPoint: THREE.Vector3) => {
    const mesh = faceMeshes.current.get(faceId)
    if (!mesh) return null

    const localPoint = mesh.worldToLocal(worldPoint.clone())

    return { u: localPoint.x / CM_TO_M, v: localPoint.y / CM_TO_M }
  }, [])

  const setupDragPlane = useCallback((faceId: string) => {
    const mesh = faceMeshes.current.get(faceId)
    if (!mesh) return

    const facePos = new THREE.Vector3()
    mesh.getWorldPosition(facePos)
    /* World, not local: the mesh sits under a face group carrying the hinge
       rotation, so its own quaternion says nothing about where it faces */
    const worldQuaternion = new THREE.Quaternion()
    mesh.getWorldQuaternion(worldQuaternion)
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(worldQuaternion)
    dragPlaneRef.current.setFromNormalAndCoplanarPoint(normal, facePos)
  }, [])

  /* A press on a panel in shape mode is a bend once it has moved far enough to
     stop being a tap. The starting angle and pointer were already captured on
     the press, when orbit was locked, so neither can drift before this point. */
  const startBendIfDragged = useCallback((e: PointerEvent) => {
    if (!BEND_AFFORDANCES.drag || bendDragRef.current) return

    const down = pointerDownRef.current
    if (!down?.bend) return
    if (useWallStore.getState().editorMode !== 'shape') return
    if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < TAP_SLOP_PX) return

    const { selectFace } = useWallStore.getState()
    bendDragRef.current = down.bend
    /* The card is the readout for the panel in your hand, so grabbing one shows it */
    selectFace(down.faceId)
    isDraggingRef.current = true
    document.body.style.cursor = 'grabbing'
  }, [])

  /* A press on a facet is a tap until it moves: only then does it pick the
     volume up, so a tap never shifts the volume on its way to placing a hold */
  const startCarryIfDragged = useCallback((e: PointerEvent) => {
    const down = pointerDownRef.current
    if (!down?.facet || draggingHoldIdRef.current) return
    if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < TAP_SLOP_PX) return

    useWallStore.getState().selectHold(down.facet.volumeId)
    draggingHoldIdRef.current = down.facet.volumeId
    pointerDownRef.current = null
    setupDragPlane(down.faceId)
    document.body.style.cursor = 'grabbing'
  }, [setupDragPlane])

  /* Shared by hold carries and seam aiming */
  const raycaster = useRef(new THREE.Raycaster())
  const intersectPoint = useRef(new THREE.Vector3())

  /* A panel mesh is built in its face's own frame, so its world matrix is the panel's */
  const panelWorldOf = useCallback((faceId: string): THREE.Matrix4 | undefined => {
    const mesh = faceMeshes.current.get(faceId)
    if (!mesh) return undefined
    mesh.updateWorldMatrix(true, false)
    return mesh.matrixWorld
  }, [])

  const faceUnderPointer = useCallback((): { faceId: string; point: THREE.Vector3 } | null => {
    const meshes = [...faceMeshes.current.entries()]
    const hits = raycaster.current.intersectObjects(
      meshes.map(([, mesh]) => mesh),
      false,
    )
    if (hits.length === 0) return null

    const entry = meshes.find(([, mesh]) => mesh === hits[0].object)
    return entry ? { faceId: entry[0], point: hits[0].point } : null
  }, [])

  /* Whichever panel the pointer is over takes the hold, which is how a hold
     crosses a seam onto its neighbour. Runs every frame of a carry, and once
     more on release so the drop is judged where the hand let go */
  const carryHoldToPointer = useCallback(() => {
    const holdId = draggingHoldIdRef.current
    if (!holdId) return

    const state = useWallStore.getState()
    const hold = state.wall.holds.find((h) => h.id === holdId)
    const from = hold && homeFaceId(hold, state.wall.holds)
    if (!hold || !from) return
    const heldFaceId = state.heldHolds[0]?.faceId ?? from

    raycaster.current.setFromCamera(pointerNDC.current, camera)

    /* Over a panel, the hold goes there. Past the edge of the wall it keeps
       sliding on the plane of the panel it is already on, so a drag that leaves
       the wall clamps at the edge instead of stopping dead */
    const over = faceUnderPointer()

    /* Over a volume's facet, in front of any panel, the hold seats on it as a
       click would bolt it there (ADR-018). A volume never sits on a volume */
    const facet = hold.type === 'volume' ? null : facetOnWallUnderRay(raycaster.current.ray, state.wall.holds, panelWorldOf)
    if (facet && (!over || facet.distance <= over.point.distanceTo(raycaster.current.ray.origin))) {
      useWallStore.getState().holdHoldOnFacet(holdId, facet.volumeId, facet.hit.index, facet.hit.u, facet.hit.v)
      return
    }
    const target =
      over ??
      (raycaster.current.ray.intersectPlane(dragPlaneRef.current, intersectPoint.current)
        ? { faceId: heldFaceId, point: intersectPoint.current }
        : null)
    if (!target) return

    const coords = worldToFaceCoords(target.faceId, target.point)
    /* The hold goes where the pointer goes and says what it is sitting on,
       rather than being stopped by it (ADR-007, amended) */
    if (coords) useWallStore.getState().holdHold(holdId, coords.u, coords.v, target.faceId)

    /* The plane follows the panel the hold is over, so leaving the wall from a
       bent panel slides along that panel rather than the one it started on */
    if (over && over.faceId !== heldFaceId) setupDragPlane(over.faceId)
  }, [camera, faceUnderPointer, panelWorldOf, worldToFaceCoords, setupDragPlane])

  /* Track pointer position in NDC via native DOM events on the canvas */
  useEffect(() => {
    const canvas = gl.domElement

    const aimAt = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointerNDC.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointerNDC.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      pointerClientY.current = e.clientY
    }

    const onPointerMove = (e: PointerEvent) => {
      if (activePointerIdRef.current !== null && (e.pointerId ?? 1) !== activePointerIdRef.current) return
      aimAt(e)
      /* A carry, seam or bend follows the pointer from the frame loop, which
         only runs when asked */
      if (activePointerIdRef.current !== null) invalidate()

      startBendIfDragged(e)
      startCarryIfDragged(e)
    }

    const onPointerUp = (e: PointerEvent) => {
      if ((e.pointerId ?? 1) !== activePointerIdRef.current || e.button !== 0) return
      startBendIfDragged(e)
      const bend = bendDragRef.current
      if (bend) {
        useWallStore.getState().setFaceAngle(bend.faceId, bendDragAngle(bend, e.clientY), bendGestureIdRef.current)
      }
      /* Letting go is what commits a seam. A press that never drew one is a
         tap, and falls through to selecting the panel */
      if (drawingOnFaceRef.current) {
        const store = useWallStore.getState()
        if (store.drawnSeam?.seam) {
          store.releaseSeam()
          pointerDownRef.current = null
        } else {
          store.cancelSeam()
        }
      }

      const down = pointerDownRef.current
      if (down && !bendDragRef.current && isTap(down, e)) resolveTap(down)

      /* Letting go is what commits the move. A hold let go over a neighbour
         has nowhere to land, and springs back to where it was picked up. The
         last move and the release can arrive before a frame has run, so the
         drop is judged where the hand let go, not where the last frame left it */
      if (draggingHoldIdRef.current) {
        aimAt(e)
        carryHoldToPointer()
        useWallStore.getState().dropHold()
      }

      finishGesture()
    }

    const onCancel = () => {
      /* Bends are committed through the store as they move. Interruption keeps
         the last legal angle; one undo still returns to the press. A carried
         hold only lands on a real release, so an interruption springs it back */
      if (drawingOnFaceRef.current) useWallStore.getState().cancelSeam()
      if (draggingHoldIdRef.current) useWallStore.getState().cancelHoldDrag()
      useWallStore.getState().cancelShape()
      finishGesture()
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const historyShortcut = ((e.metaKey || e.ctrlKey) && KEYBOARD_SHORTCUTS.UNDO.includes(e.key)) ||
        (e.ctrlKey && KEYBOARD_SHORTCUTS.REDO.includes(e.key))
      if (e.key === 'Escape' || historyShortcut) {
        useWallStore.getState().cancelShape()
        if (pointerDownRef.current?.bend || draggingHoldIdRef.current) onCancel()
      }
    }

    const onPointerCancel = (e: PointerEvent) => {
      if ((e.pointerId ?? 1) === activePointerIdRef.current) onCancel()
    }

    canvas.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    window.addEventListener('blur', onCancel)
    /* Capture ends the pointer gesture before the editor's history listener,
       regardless of the order React mounted the two hooks. */
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      canvas.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('blur', onCancel)
      window.removeEventListener('keydown', onKeyDown, true)
      finishGesture()
    }
  }, [gl.domElement, startBendIfDragged, startCarryIfDragged, finishGesture, carryHoldToPointer])

  /* Every frame while drawing a seam: the line runs through where the panel
     was pressed and where the pointer is now, on that panel. Past the panel's
     edge the pointer keeps aiming on the panel's own plane */
  const aimSeamAtPointer = useCallback(
    (faceId: string) => {
      const mesh = faceMeshes.current.get(faceId)
      if (!mesh) return

      raycaster.current.setFromCamera(pointerNDC.current, camera)
      const hit = raycaster.current.intersectObject(mesh, false)[0]
      const point =
        hit?.point ??
        (raycaster.current.ray.intersectPlane(dragPlaneRef.current, intersectPoint.current)
          ? intersectPoint.current
          : null)
      if (!point) return

      const coords = worldToFaceCoords(faceId, point)
      if (coords) useWallStore.getState().aimSeam([coords.u, coords.v])
    },
    [camera, worldToFaceCoords],
  )

  /* Screen travel drives the bend even when the hinge is edge-on to the camera.
     The store still owns collision and angle limits. */
  const turnPanelToPointer = useCallback((drag: BendDrag) => {
    useWallStore.getState().setFaceAngle(
      drag.faceId,
      bendDragAngle(drag, pointerClientY.current),
      bendGestureIdRef.current,
    )
  }, [])

  useFrame(() => {
    if (bendDragRef.current) {
      turnPanelToPointer(bendDragRef.current)
      return
    }

    if (drawingOnFaceRef.current) {
      aimSeamAtPointer(drawingOnFaceRef.current)
      return
    }

    carryHoldToPointer()
  })

  /* Face press: remembered, then resolved on release. With a blade or trim
     armed it also starts a seam, which the release commits or cancels */
  const handleFacePointerDown = useCallback(
    (faceId: string) => (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      if (useWallStore.getState().editorMode === 'select') return
      if (activePointerIdRef.current !== null || e.nativeEvent.isPrimary === false || e.nativeEvent.button !== 0) return

      if (useWallStore.getState().shapePreview) return
      const coords = worldToFaceCoords(faceId, e.point)
      if (!coords) return
      activePointerIdRef.current = e.nativeEvent.pointerId ?? 1

      const { editorMode: mode, wall } = useWallStore.getState()
      const structuralFace = wall.faces.byId[faceId]
      const bendable = structuralFace && !faceBendIsLocked(wall.faces, faceId)
      const bend = bendable && mode === 'shape' && BEND_AFFORDANCES.drag && e.nativeEvent.button === 0
        ? beginBendDrag(faceId, structuralFace.angle, e.nativeEvent.clientY)
        : null
      pointerClientY.current = e.nativeEvent.clientY
      pointerDownRef.current = {
        clientX: e.nativeEvent.clientX,
        clientY: e.nativeEvent.clientY,
        time: e.nativeEvent.timeStamp,
        faceId,
        ...coords,
        bend,
      }

      if (bend) {
        bendGestureIdRef.current = crypto.randomUUID()
        lockOrbit()
      }
      /* A shaped branch still draws its seam, red and with the reason, so the
         press holds the camera instead of turning it */
      if (mode === 'blade' || mode === 'trim') {
        useWallStore.getState().beginSeam(mode, faceId, [coords.u, coords.v])
        if (!useWallStore.getState().drawnSeam) return
        setupDragPlane(faceId)
        drawingOnFaceRef.current = faceId
        /* Now, not on the next frame: orbit already has the press, and the
           first few moves would turn the camera before a re-render stopped it */
        lockOrbit()
        document.body.style.cursor = 'crosshair'
      }
    },
    [worldToFaceCoords, setupDragPlane, lockOrbit],
  )

  /* A face is clickable, so it says so; holds set their own cursor and stop
     the event before it reaches here */
  const handleFacePointerEnter = useCallback((faceId: string) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (isDraggingRef.current || useWallStore.getState().editorMode === 'select') return

    const state = useWallStore.getState()
    const turnable = BEND_AFFORDANCES.drag && state.editorMode === 'shape' && !faceBendIsLocked(state.wall.faces, faceId)
    document.body.style.cursor = turnable ? 'grab' : 'pointer'
  }, [])

  const handleFacePointerLeave = useCallback(() => {
    if (!isDraggingRef.current) document.body.style.cursor = 'default'
  }, [])

  /* A press on a volume's facet that a click would bolt a hold to (ADR-018).
     Remembered, not acted on: the release decides between placing and
     carrying. The camera stays put, as it does for any press on a hold */
  const pressFacet = useCallback((holdId: string, e: ThreeEvent<PointerEvent>): boolean => {
    const state = useWallStore.getState()
    const volume = state.wall.holds.find((h) => h.id === holdId)
    if (!volume || volume.mount.kind !== 'face' || !placesOnFacets(state)) return false
    const hit = facetUnderPointer(volume, e.ray, e.object)
    if (!hit) return false

    activePointerIdRef.current = e.nativeEvent.pointerId ?? 1
    pointerDownRef.current = {
      clientX: e.nativeEvent.clientX,
      clientY: e.nativeEvent.clientY,
      time: e.nativeEvent.timeStamp,
      faceId: volume.mount.faceId,
      u: volume.u,
      v: volume.v,
      bend: null,
      facet: { volumeId: holdId, index: hit.index, u: hit.u, v: hit.v },
    }
    lockOrbit()
    return true
  }, [lockOrbit])

  /* Hold pointer down — select + start drag, save pre-drag position */
  const handleHoldPointerDown = useCallback((holdId: string) => (e: ThreeEvent<PointerEvent>) => {
    /* While shaping or cutting panels a hold is scenery: let the press fall
       through to the panel underneath rather than grabbing something the mode
       picker says is not what clicks are for */
    if (useWallStore.getState().editorMode !== 'holds' || useWallStore.getState().shapePreview) return

    e.stopPropagation()
    if (activePointerIdRef.current !== null || e.nativeEvent.isPrimary === false || e.nativeEvent.button !== 0) return

    /* A volume's hit area wraps the holds bolted to it: a press over one of them is a press on it */
    const pressedId = riderUnderPointer(holdId, e) ?? holdId
    if (pressedId === holdId && pressFacet(holdId, e)) return
    useWallStore.getState().selectHold(pressedId)

    const holds = useWallStore.getState().wall.holds
    const hold = holds.find((h) => h.id === pressedId)
    /* A hold on a volume slides on its volume's panel once it leaves the facets (ADR-018) */
    const faceId = hold && homeFaceId(hold, holds)
    if (!faceId) return

    activePointerIdRef.current = e.nativeEvent.pointerId ?? 1
    draggingHoldIdRef.current = pressedId
    isDraggingRef.current = true
    setupDragPlane(faceId)
    document.body.style.cursor = 'grabbing'
  }, [setupDragPlane, pressFacet])

  return {
    registerFaceMesh,
    faceIdOfMesh,
    ...selection,
    isDragging: isDraggingRef,
    handleFacePointerDown,
    handleFacePointerEnter,
    handleFacePointerLeave,
    handleHoldPointerDown,
  }
}

/** The hold on a volume's facet under a press on that volume, if the press is over one */
function riderUnderPointer(volumeId: string, e: ThreeEvent<PointerEvent>): string | undefined {
  const holds = useWallStore.getState().wall.holds
  const volume = holds.find((hold) => hold.id === volumeId)
  if (volume?.type !== 'volume') return undefined
  const hit = facetUnderPointer(volume, e.ray, e.object)
  return hit ? riderAt(holds, volumeId, hit.index, hit.u, hit.v)?.id : undefined
}

function isTap(down: PointerDown, up: PointerEvent): boolean {
  const distance = Math.hypot(up.clientX - down.clientX, up.clientY - down.clientY)
  return distance < TAP_SLOP_PX && up.timeStamp - down.time < TAP_MS
}

function resolveTap(down: PointerDown) {
  const { editorMode, selectedHoldIds, placedHoldId, selectHold, selectFace, addHold, addHoldOnFacet } = useWallStore.getState()

  /* Only remembered where a click would place, so a tap there places */
  if (down.facet) {
    addHoldOnFacet(down.facet.volumeId, down.facet.index, down.facet.u, down.facet.v)
    return
  }

  const action = resolveWallTap({ mode: editorMode, selectedHoldIds, placedHoldId, hitFaceId: down.faceId })

  if (action === 'deselectHold') selectHold(null)
  else if (action === 'selectFace') selectFace(down.faceId)
  else addHold(down.faceId, down.u, down.v)
}
