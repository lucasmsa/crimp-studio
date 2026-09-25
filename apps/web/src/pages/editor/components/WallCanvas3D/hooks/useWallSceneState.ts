import type { HoldSelectionRectangle } from './useHoldBoxSelection'
import { useRef, useMemo, useCallback } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { computeFaceTransforms, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { useShallow } from 'zustand/react/shallow'
import { useWallStore } from '@/stores/wallStore'
import { faceBendIsLocked } from '@/stores/utils/faceStructureIsLocked'
import { useWallInteraction } from './useWallInteraction'
import { useFaceAngleSprings } from './useFaceAngleSprings'
import { panelDepthCue } from '../utils/panelGeometry'
import { wallCenteringOffset } from '../utils/wallCentering'
import { previewFaceTree } from '../utils/previewFaceTree'
import { heldHoldsOnFace, heldHoldWarnings } from '../utils/heldHold'

export function useWallSceneState(onDragStateChange: (isDragging: boolean) => void, onSelectionRectangleChange?: (rectangle: HoldSelectionRectangle | null) => void) {
  const {
    wall,
    shapePreview,
    selectedHoldIds,
    selectedFaceId,
    deletingHoldIds,
    blockingHoldIds,
    heldHolds,
    leavingHolds,
    dismissLeaving,
    drawnSeam,
    justCut,
    leavingPanels,
    dismissLeavingPanel,
  } = useWallStore(useShallow((state) => ({
    wall: state.wall,
    shapePreview: state.shapePreview,
    selectedHoldIds: state.selectedHoldIds,
    selectedFaceId: state.selectedFaceId,
    deletingHoldIds: state.deletingHoldIds,
    blockingHoldIds: state.blockingHoldIds,
    heldHolds: state.heldHolds,
    leavingHolds: state.leavingHolds,
    dismissLeaving: state.dismissLeaving,
    drawnSeam: state.drawnSeam,
    justCut: state.justCut,
    leavingPanels: state.leavingPanels,
    dismissLeavingPanel: state.dismissLeavingPanel,
  })))

  /* A bend that stopped flashes; a hold being carried into a neighbour stays
     lit for as long as it is there; so does a hold a seam passes through or a
     trim would take. All arrive the same way here */
  const warned = useMemo(
    () => [
      ...blockingHoldIds,
      ...(shapePreview?.blockingHoldIds ?? []),
      ...heldHoldWarnings(heldHolds),
      ...(drawnSeam?.blockedHoldIds ?? []),
      ...(drawnSeam?.leavingHoldIds ?? []),
    ],
    [blockingHoldIds, heldHolds, drawnSeam, shapePreview],
  )

  const previewFaces = useMemo(() => previewFaceTree(wall.faces, shapePreview), [wall.faces, shapePreview])
  const faces = useMemo(() => {
    const candidate = resolveWallSurfaces(previewFaces)
    if (!shapePreview || shapePreview.clear) return candidate.surfaces
    // A collapsed occupied side stays visible in red at its last valid position.
    const ghosts = resolveWallSurfaces(wall.faces).surfaces.filter((face) =>
      !candidate.byId[face.id] && wall.holds.some((hold) => hold.faceId === face.id))
    return [...candidate.surfaces, ...ghosts]
  }, [previewFaces, shapePreview, wall.faces, wall.holds])
  const structural = useMemo(() => computeFaceTransforms(previewFaces), [previewFaces])

  /* The springs are the only writer of face group transforms; see the hook */
  const faceGroups = useRef(new Map<string, THREE.Group>())
  useFaceAngleSprings(previewFaces, faceGroups, justCut?.faceId ?? null, wall.faces)

  const registerFaceGroup = useCallback(
    (faceId: string) => (group: THREE.Group | null) => {
      if (group) faceGroups.current.set(faceId, group)
      else faceGroups.current.delete(faceId)
    },
    [],
  )

  const {
    registerFaceMesh,
    registerHoldMesh,
    isDragging,
    handleFacePointerDown,
    handleFacePointerEnter,
    handleFacePointerLeave,
    handleHoldPointerDown,
  } = useWallInteraction(onSelectionRectangleChange)

  /* Sync isDragging ref to callback so OrbitControls toggle stays responsive */
  const prevDraggingRef = useRef(false)
  useFrame(() => {
    if (isDragging.current !== prevDraggingRef.current) {
      prevDraggingRef.current = isDragging.current
      onDragStateChange(isDragging.current)
    }
  })

  const centering = useMemo(
    () => wallCenteringOffset(wall.width, wall.height),
    [wall.width, wall.height],
  )

  const panels = faces.map((face) => ({
    face,
    groupRef: registerFaceGroup(face.id),
    holds: heldHoldsOnFace(wall.holds, heldHolds, face.id),
    leavingHolds: leavingHolds.filter((hold) => hold.faceId === face.id),
    leavingPanels: leavingPanels.filter((panel) => panel.faceId === face.id),
    drawnSeam: drawnSeam?.faceId === face.id ? drawnSeam : null,
    cutAt: justCut?.faceId === face.id ? justCut.at : null,
    selectedHoldIds,
    isSelected: face.id === selectedFaceId,
    depthCue: face.id === selectedFaceId && face.kind === 'front'
      ? panelDepthCue(previewFaces.byId[face.ownerId], structural[face.ownerId], face.transform)
      : null,
    canBend: !faceBendIsLocked(previewFaces, face.id),
    blockingHoldIds: warned,
    deletingHoldIds,
    isDraggingAny: isDragging,
    isDimmed: selectedFaceId !== null && face.id !== selectedFaceId,
    /* Red is for what the wall refuses. A panel a trim takes along is fine to
       take, so it is hatched in ink like the offcut instead */
    isDoomed: shapePreview !== null && !shapePreview.clear &&
      (face.ownerId === shapePreview.faceId || shapePreview.blockingFaceIds.includes(face.id)),
    isCarried: Boolean(drawnSeam?.clear && drawnSeam.leavingFaceIds.includes(face.id)),
    meshRef: registerFaceMesh(face.id),
    registerHoldMesh,
    onPointerDown: handleFacePointerDown(face.id),
    onPointerEnter: handleFacePointerEnter(face.id),
    onPointerLeave: handleFacePointerLeave,
    onHoldPointerDown: handleHoldPointerDown,
    onHoldLeft: dismissLeaving,
    onPanelLeft: dismissLeavingPanel,
  }))

  return { panels, centering }
}
