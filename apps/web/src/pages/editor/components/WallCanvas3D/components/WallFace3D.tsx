import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { animated } from '@react-spring/three'
import type { DrawnSeam, Hold, LeavingPanel } from '@/stores/wallStore'
import { colors } from '@/lib/colors'
import { Hold3D } from './Hold3D'
import { HoldInstanceScope } from './HoldInstanceScope'
import { SeatedFacets3D, SeatedHolds3D } from './SeatedHolds3D'
import type { SeatedFacetGroup, SeatedVolumeGroup } from '../utils/seatedHolds'
import { LeavingPanel3D } from './LeavingPanel3D'
import { SeamOverlay } from './SeamOverlay'
import { HatchFill } from './HatchFill'
import { HingeAxis } from './HingeAxis'
import { BEND_AFFORDANCES } from '../../../config/bendAffordances'
import { CM_TO_M } from '@crimp-studio/wall-geometry'
import type { WallFace } from '@crimp-studio/wall-geometry'
import { SCENE_STYLE } from '../config/sceneStyleConfig'
import { SEAM_LIFT, SEAM_WIDTH } from '../config/seamStyle'

import { useWallFaceAppearance } from '../hooks/useWallFaceAppearance'
import { placementGlowCacheKey, patchPlacementGlow } from '../utils/placementGlowShader'
import { patchWallMaterial, wallMaterialCacheKey } from '../utils/shadeHatchShader'
import type { BoardRole } from '../utils/kitBoard'

interface WallFace3DProps {
  face: WallFace
  holds: Hold[]
  /** Holds history took off this panel, drawn popping off until they are done */
  leavingHolds: Hold[]
  /** Holds bolted to the facets of each volume on this panel, by volume id (ADR-018) */
  riders: ReadonlyMap<string, SeatedFacetGroup[]>
  /** Holds history took off those facets, drawn popping off */
  seatedLeaving: SeatedVolumeGroup[]
  /** Offcuts a trim took off this panel, drawn falling until they are done */
  leavingPanels: LeavingPanel[]
  /** A seam being drawn on this panel */
  drawnSeam: DrawnSeam | null
  /** When this panel was made by a blade, so its seam flashes and it opens and settles */
  cutAt: number | null
  selectedHoldIds: string[]
  registerHoldMesh: (id: string) => (mesh: THREE.Mesh | null) => void
  /** This panel has the focus, so its hinge is drawn */
  isSelected: boolean
  canBend: boolean
  blockingHoldIds: string[]
  deletingHoldIds: string[]
  isDraggingAny: React.RefObject<boolean>
  /** Another panel has the focus, so this one steps back */
  isDimmed: boolean
  /** A shape being previewed collides with or through this panel */
  isDoomed: boolean
  /** A trim being drawn would take this panel with the offcut */
  isCarried: boolean
  /** A blade seam being drawn would split the hinge this panel hangs from */
  isInTheWay: boolean
  /** A box's front or side, drawn as a board; null for a panel of the wall */
  board: BoardRole
  /** The angle springs drive this group directly, so it takes no transform props */
  groupRef: React.Ref<THREE.Group>
  meshRef?: React.Ref<THREE.Mesh>
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void
  onPointerEnter: (e: ThreeEvent<PointerEvent>) => void
  /** Aims the empty-wall glow; never changes what a press does */
  onPointerMove: (e: ThreeEvent<PointerEvent>) => void
  onPointerLeave: () => void
  onHoldPointerDown: (holdId: string) => (e: ThreeEvent<PointerEvent>) => void
  /** Aims the placement glow over a hold: a volume's facet takes it, anything else hides it */
  onHoldAim: (holdId: string) => (e: ThreeEvent<PointerEvent>) => boolean
  onHoldAimEnd: () => void
  onHoldLeft: (holdId: string) => void
  onPanelLeft: (panelId: string) => void
  /** A colour to draw a hold in instead of its paint, as a problem lights its holds and dims the rest */
  holdColor?: (holdId: string) => string | undefined
  /** Holds drawn see-through because they are not on the wall yet, as a generated problem's new holds */
  holdGhost?: (holdId: string) => boolean
}

const ignorePointer = () => {}

/**
 * One flat panel of the wall, with the holds bolted to it. The group carries
 * the face's hinge transform, so everything under it (holds, overlay, outline)
 * rides the angle without any of them knowing about it.
 *
 * The panel extrudes backwards, surface at local z=0: with a centred slab, two
 * panels bent apart leave a wedge at the seam, and this puts the fold line on
 * both front surfaces instead.
 */
export function WallFace3D({
  face,
  holds,
  leavingHolds,
  riders,
  seatedLeaving,
  leavingPanels,
  drawnSeam,
  cutAt,
  selectedHoldIds,
  registerHoldMesh,
  isSelected,
  canBend,
  blockingHoldIds,
  deletingHoldIds,
  isDraggingAny,
  isDimmed,
  isDoomed,
  isCarried,
  isInTheWay,
  board,
  groupRef,
  meshRef,
  onPointerDown,
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  onHoldPointerDown,
  onHoldAim,
  onHoldAimEnd,
  onHoldLeft,
  onPanelLeft,
  holdColor,
  holdGhost,
}: WallFace3DProps) {
  const { texture, slab, outlineGeometry, surfaceColor, seam, seamColor, gradientMap, outlineColor, outlineShape, drawsOverNeighbour } =
    useWallFaceAppearance(face, isDimmed, isDoomed, cutAt, canBend, isSelected, board, isInTheWay)

  const renderHold = (hold: Hold): React.ReactNode => {
    const facets = riders.get(hold.id)
    return (
      <Hold3D
        key={hold.id}
        hold={hold}
        riders={facets && <SeatedFacets3D facets={facets} renderHold={renderHold} />}
        isSelected={selectedHoldIds.includes(hold.id)}
        meshRef={registerHoldMesh(hold.id)}
        isBlocking={blockingHoldIds.includes(hold.id)}
        isDeleting={deletingHoldIds.includes(hold.id)}
        isDimmed={isDimmed}
        color={holdColor?.(hold.id)}
        isGhost={holdGhost?.(hold.id)}
        isDraggingAny={isDraggingAny}
        onPointerDown={onHoldPointerDown(hold.id)}
        onAim={onHoldAim(hold.id)}
        onAimEnd={onHoldAimEnd}
      />
    )
  }

  /* Already off the wall; only the pop-off is left to draw. Not selectable,
     not a pointer target */
  const renderLeavingHold = (hold: Hold) => (
    <Hold3D
      key={`leaving-${hold.id}`}
      hold={hold}
      isSelected={false}
      isDeleting
      isDimmed={isDimmed}
      isDraggingAny={isDraggingAny}
      onPointerDown={ignorePointer}
      onLeft={() => onHoldLeft(hold.id)}
    />
  )

  return (
    <group ref={groupRef}>
      <HoldInstanceScope>
        {holds.map(renderHold)}
        {leavingHolds.map(renderLeavingHold)}
        <SeatedHolds3D groups={seatedLeaving} renderHold={renderLeavingHold} />
      </HoldInstanceScope>

      {leavingPanels.map((panel) => (
        <LeavingPanel3D
          key={panel.id}
          panel={panel}
          isDraggingAny={isDraggingAny}
          onLeft={() => onPanelLeft(panel.id)}
        />
      ))}

      {drawnSeam && <SeamOverlay drawn={drawnSeam} />}

      {isCarried && <HatchFill shape={outlineShape} color={colors.scene.outline} />}

      {isInTheWay && <HatchFill shape={outlineShape} color={colors.error} />}

      {/* The bend rod would sit on the red hinge a refused seam has to miss */}
      {isSelected && canBend && !isInTheWay && BEND_AFFORDANCES.hinge && <HingeAxis face={face} />}

      {/* Ink line along the hinge, which every face keeps at v = 0. Two panels
          folded flat leave only a hairline between their rims, which reads as
          nothing at all from the front */}
      {seam && (
        <mesh
          position={[((seam.from + seam.to) / 2) * CM_TO_M, SEAM_WIDTH / 2, SEAM_LIFT]}
          raycast={() => null}
        >
          <planeGeometry args={[(seam.to - seam.from) * CM_TO_M, SEAM_WIDTH]} />
          <animated.meshBasicMaterial color={seamColor} />
        </mesh>
      )}

      <mesh
        ref={meshRef}
        onPointerDown={onPointerDown}
        onPointerEnter={onPointerEnter}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        castShadow
        receiveShadow
        geometry={slab}
      >
        {SCENE_STYLE === 'toon' ? (
          <>
            {/* Shadow from the back face: a panel is a slab, so its far side puts
                that thickness between caster and receiver */}
            <meshToonMaterial
              color={surfaceColor}
              map={texture}
              gradientMap={gradientMap}
              shadowSide={THREE.BackSide}
              onBeforeCompile={patchWallMaterial}
              customProgramCacheKey={wallMaterialCacheKey}
              polygonOffset={drawsOverNeighbour}
              polygonOffsetFactor={-1}
              polygonOffsetUnits={-1}
            />
            {/* Inverted hull rim around the panel */}
            <mesh geometry={outlineGeometry!} raycast={() => null}>
              <meshBasicMaterial color={outlineColor} side={THREE.BackSide} />
            </mesh>
          </>
        ) : (
          <meshStandardMaterial
            color={surfaceColor}
            map={texture}
            roughness={0.85}
            metalness={0.05}
            onBeforeCompile={patchPlacementGlow}
            customProgramCacheKey={placementGlowCacheKey}
          />
        )}
      </mesh>
    </group>
  )
}
