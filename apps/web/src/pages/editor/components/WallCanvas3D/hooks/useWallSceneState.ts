import { useRef, useMemo, useCallback } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { useShallow } from 'zustand/react/shallow'
import { useWallStore } from '@/stores/wallStore'
import { faceBendIsLocked } from '@/stores/utils/faceStructureIsLocked'
import { isOnFace } from '@/stores/utils/holdMounts'
import { useWallInteraction } from './useWallInteraction'
import { useFaceAngleSprings } from './useFaceAngleSprings'
import { usePlacementGlow } from './usePlacementGlow'
import { wallCenteringOffset } from '../utils/wallCentering'
import { previewFaceTree } from '../utils/previewFaceTree'
import { heldHoldWarnings, heldResizeWarnings, holdsAsHeld, holdsAsResized } from '../utils/heldHold'
import { seatedHoldGroups } from '../utils/seatedHolds'
import { useSwapPreviewStore } from '@/stores/swapPreview'

export function useWallSceneState(onDragStateChange: (isDragging: boolean) => void) {
  const {
    wall,
    shapePreview,
    selectedHoldIds,
    selectedFaceId,
    deletingHoldIds,
    blockingHoldIds,
    heldHolds,
    heldResize,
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
    heldResize: state.heldResize,
    leavingHolds: state.leavingHolds,
    dismissLeaving: state.dismissLeaving,
    drawnSeam: state.drawnSeam,
    justCut: state.justCut,
    leavingPanels: state.leavingPanels,
    dismissLeavingPanel: state.dismissLeavingPanel,
  })))

  const swapDropping = useSwapPreviewStore((state) => state.droppingHoldIds)

  /* A bend that stopped flashes; a hold being carried into a neighbour stays
     lit for as long as it is there; so does a hold a seam passes through or a
     trim would take. All arrive the same way here */
  const warned = useMemo(
    () => [
      ...blockingHoldIds,
      ...(shapePreview?.blockingHoldIds ?? []),
      ...heldHoldWarnings(heldHolds, wall.holds),
      ...heldResizeWarnings(heldResize),
      /* A hovered model or family on the card names the holds it would take off a volume */
      ...swapDropping,
      ...(drawnSeam?.blockedHoldIds ?? []),
      /* A clear trim is allowed to take its holds, so only a refused one reddens them */
      ...(drawnSeam && !drawnSeam.clear ? drawnSeam.leavingHoldIds : []),
    ],
    [blockingHoldIds, heldHolds, heldResize, swapDropping, wall.holds, drawnSeam, shapePreview],
  )

  const previewFaces = useMemo(() => previewFaceTree(wall.faces, shapePreview), [wall.faces, shapePreview])
  const faces = useMemo(() => {
    const candidate = resolveWallSurfaces(previewFaces)
    if (!shapePreview || shapePreview.clear) return candidate.surfaces
    // A collapsed occupied side stays visible in red at its last valid position.
    const ghosts = resolveWallSurfaces(wall.faces).surfaces.filter((face) =>
      !candidate.byId[face.id] && wall.holds.some((hold) => isOnFace(hold, face.id)))
    return [...candidate.surfaces, ...ghosts]
  }, [previewFaces, shapePreview, wall.faces, wall.holds])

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
    faceIdOfMesh,
    registerHoldMesh,
    isDragging,
    handleFacePointerDown,
    handleFacePointerEnter,
    handleFacePointerLeave,
    handleHoldPointerDown,
  } = useWallInteraction()

  const { wallRef, onPointerMove: aimPlacementGlow, onPointerLeave: dropPlacementGlow, onHoldAim, onHoldAimEnd } = usePlacementGlow(faceIdOfMesh)
  const onFacePointerLeave = useCallback(() => {
    handleFacePointerLeave()
    dropPlacementGlow()
  }, [handleFacePointerLeave, dropPlacementGlow])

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

  /* A hold carried over a volume's facet draws seated there, ridden by that volume */
  const drawnHolds = useMemo(
    () => holdsAsResized(holdsAsHeld(wall.holds, heldHolds), heldResize),
    [wall.holds, heldHolds, heldResize],
  )

  const panels = faces.map((face) => {
    const holds = drawnHolds.filter((hold) => isOnFace(hold, face.id))
    const leavingOnFace = leavingHolds.filter((hold) => isOnFace(hold, face.id))
    return {
      face,
      groupRef: registerFaceGroup(face.id),
      holds,
      leavingHolds: leavingOnFace,
      /* Holds on the facets of this panel's volumes, handed to each volume to
         draw inside its own springs, so a turn, a nudge or a refused drop moves
         them with it; leaving ones may sit on a volume that is leaving too (ADR-018) */
      riders: new Map(seatedHoldGroups(holds, drawnHolds).map((group) => [group.volumeId, group.facets])),
      seatedLeaving: seatedHoldGroups([...holds, ...leavingOnFace], leavingHolds),
      leavingPanels: leavingPanels.filter((panel) => panel.faceId === face.id),
      drawnSeam: drawnSeam?.faceId === face.id ? drawnSeam : null,
      cutAt: justCut?.faceId === face.id ? justCut.at : null,
      selectedHoldIds,
      isSelected: face.id === selectedFaceId,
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
      onPointerMove: aimPlacementGlow,
      onPointerLeave: onFacePointerLeave,
      onHoldPointerDown: handleHoldPointerDown,
      onHoldAim,
      onHoldAimEnd,
      onHoldLeft: dismissLeaving,
      onPanelLeft: dismissLeavingPanel,
    }
  })

  return { panels, centering, wallRef }
}
