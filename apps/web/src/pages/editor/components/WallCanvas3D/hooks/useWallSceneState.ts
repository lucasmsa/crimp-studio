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
import { refusedResizeFaces } from '../utils/wallResize'
import { boardRole } from '../utils/kitBoard'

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
    heldWallResize,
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
    heldWallResize: state.heldWallResize,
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
      /* A side dragged inward names the holds it would take off the plywood (ADR-020) */
      ...(heldWallResize?.droppedHoldIds ?? []),
      ...(drawnSeam?.blockedHoldIds ?? []),
      /* A clear trim is allowed to take its holds, so only a refused one reddens them */
      ...(drawnSeam && !drawnSeam.clear ? drawnSeam.leavingHoldIds : []),
    ],
    [blockingHoldIds, heldHolds, heldResize, swapDropping, heldWallResize, wall.holds, drawnSeam, shapePreview],
  )

  /* A side being dragged draws the wall where it would land, before the wall changes */
  const previewFaces = useMemo(
    () => heldWallResize?.tree ?? previewFaceTree(wall.faces, shapePreview),
    [heldWallResize, wall.faces, shapePreview],
  )
  const resizeRefusedFaceIds = useMemo(() => refusedResizeFaces(wall.faces, heldWallResize), [wall.faces, heldWallResize])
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
    () => heldWallResize
      ? [...heldWallResize.holds, ...heldWallResize.droppedHolds]
      : holdsAsResized(holdsAsHeld(wall.holds, heldHolds), heldResize),
    [wall.holds, heldHolds, heldResize, heldWallResize],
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
      isDoomed: (shapePreview !== null && !shapePreview.clear &&
        (face.ownerId === shapePreview.faceId || shapePreview.blockingFaceIds.includes(face.id))) ||
        resizeRefusedFaceIds.has(face.ownerId),
      isCarried: Boolean(drawnSeam?.clear && drawnSeam.leavingFaceIds.includes(face.id)),
      isInTheWay: Boolean(drawnSeam && !drawnSeam.clear && drawnSeam.blockedFaceIds.includes(face.id)),
      board: boardRole(face, previewFaces),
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
