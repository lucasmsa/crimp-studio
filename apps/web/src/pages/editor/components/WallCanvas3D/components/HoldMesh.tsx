import { useMemo } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { animated } from '@react-spring/three'
import type { Hold } from '@/stores/wallStore'
import { useWallStore } from '@/stores/wallStore'
import { colors } from '@/lib/colors'
import { useSceneRoom } from '../hooks/useSceneRoom'
import { createGripTexture } from '../utils/holdGeometry'
import { computeHitCenter, computeHitRadius } from '../utils/holdHitArea'
import { holdGeometryConfigs } from '../config/holdGeometryConfig'
import { getHoldVisualState } from '../config/holdVisualConfig'
import { SCENE_STYLE } from '../config/sceneStyleConfig'
import { CM_TO_M, HOLD_EMBED_DEPTH } from '@crimp-studio/wall-geometry'
import type { HoldGeometrySet } from '../utils/holdGeometrySet'
import { useHoldHover } from '../hooks/useHoldHover'
import { useReportCollisionBox } from '../hooks/useReportCollisionBox'
import { useHoldSurface } from '../hooks/useHoldSurface'
import { useHoldSpring } from '../hooks/useHoldSpring'
import { HoldOwnMesh } from './HoldOwnMesh'
import { useHoldInstanceBatches } from '../hooks/useHoldInstanceScope'
import { useHoldInstance } from '../hooks/useHoldInstance'
import { HOLD_PROXY_LAYERS, HOLD_PROXY_MATERIAL } from '../utils/holdProxy'
import { hitAreaTag } from '../utils/holdHitArea'

/** How far a hold on an unfocused panel fades toward the background */
const DIM_AMOUNT = 0.45
/** A hold that is not on the wall yet (a problem's new hold): see-through body, solid ink outline */
const GHOST_OPACITY = 0.5

/* Shared grip texture — created once, reused across all holds */
let sharedGripTexture: THREE.CanvasTexture | null = null
function getGripTexture(): THREE.CanvasTexture {
  if (!sharedGripTexture) sharedGripTexture = createGripTexture()
  return sharedGripTexture
}

export interface HoldMeshProps {
  hold: Hold
  meshRef?: React.Ref<import('three').Mesh>
  /** Geometry shared with every hold of the same model and size */
  shapes: HoldGeometrySet
  flatShading: boolean
  isSelected: boolean
  isBlocking?: boolean
  /** Its panel is not the focused one, so the hold steps back with it */
  isDimmed?: boolean
  /** Plays the pop-off exit animation, then removes the hold from the store */
  isDeleting?: boolean
  /**
   * What to do once the pop-off has finished, in place of removing the hold.
   * For a hold that history already took off the wall and is only being drawn
   * leaving, so the pop-off must not touch the wall itself
   */
  onLeft?: () => void
  isDraggingAny: React.RefObject<boolean>
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void
  /** Aims the placement glow while the pointer moves over the hold; true when a click would place on it */
  onAim?: (e: ThreeEvent<PointerEvent>) => boolean
  onAimEnd?: () => void
  /** For a volume: the holds bolted to it, in its model frame */
  riders?: React.ReactNode
  /** Drawn in this colour instead of its paint, which stays as it is (a problem lit on the wall) */
  color?: string
  /** Not bolted on yet: a hold a generated problem would add (ADR-027) */
  isGhost?: boolean
}

/**
 * Shared visual for a hold on the wall: hit sphere, spring animations, and
 * the textured mesh. Geometry comes pre-built (procedural or GLB-backed)
 * with its back face at z=0, and is never disposed here: other holds draw it.
 */
export function HoldMesh({
  hold,
  meshRef,
  shapes,
  flatShading,
  isSelected,
  isBlocking,
  isDimmed = false,
  isDeleting = false,
  onLeft,
  isDraggingAny,
  onPointerDown,
  onAim,
  onAimEnd,
  riders,
  color,
  isGhost = false,
}: HoldMeshProps) {
  const { isHovered, onPointerEnter, onPointerMove, onPointerLeave } = useHoldHover(hold.id, isDraggingAny, { onAim, onAimEnd })
  const room = useSceneRoom()
  const removeHold = useWallStore((s) => s.removeHold)

  const baseColor = color ?? hold.color ?? colors.holds[hold.type]
  /* Holds ride their panel's focus: a lit hold on a dimmed panel pulled the
     eye straight back to the panel you had just stepped away from */
  const holdColor = useMemo(
    () =>
      isDimmed
        ? new THREE.Color(baseColor).lerp(new THREE.Color(room.bottom), DIM_AMOUNT)
        : new THREE.Color(baseColor),
    [baseColor, isDimmed, room.bottom],
  )
  const config = holdGeometryConfigs[hold.type]
  /* Suppress hover effect while any hold is being dragged */
  const visual = getHoldVisualState({
    isSelected,
    isHovered: isHovered && !isDraggingAny.current,
    isBlocking,
  })

  const { geometry } = shapes
  useReportCollisionBox(hold, geometry)
  const surface = useHoldSurface(hold, shapes)

  /* GLB hold geometry is STL-derived and has no UVs; sampling the grip maps
     without them corrupts the shading (flat plastic look, black under some
     rigs). Only procedural geometries get the grip texture. */
  const hasUVs = geometry.hasAttribute('uv')
  const gripTexture = useMemo(() => (hasUVs ? getGripTexture() : null), [hasUVs])
  const outlineGeometry = SCENE_STYLE === 'toon' ? shapes.outline() : null
  const hitRadius = useMemo(() => computeHitRadius(geometry), [geometry])
  const hitCenter = useMemo(() => computeHitCenter(geometry), [geometry])

  const posX = hold.u * CM_TO_M
  const posY = hold.v * CM_TO_M
  /* Face frames put the surface at local z=0, so the hold only clears the
     embed depth; the panel itself extrudes backwards behind it */
  const posZ = -HOLD_EMBED_DEPTH + config.zOffset

  const rotationZ = THREE.MathUtils.degToRad(hold.rotation ?? 0)

  /* What the hold's material shows, whether it draws itself or a batch draws it */
  const look = {
    color: visual.colorOverride ?? holdColor,
    emissive: visual.colorOverride ?? '#ffffff',
    emissiveIntensity: visual.emissiveIntensity,
    opacity: isGhost ? GHOST_OPACITY : visual.opacity,
    fade: isDimmed ? 1 - DIM_AMOUNT : 1,
  }

  /* Under a panel the hold is drawn by that panel's batches, and its own mesh
     is a stand-in that springs, measures and is picked as before */
  const batches = useHoldInstanceBatches()
  const proxyRef = useHoldInstance(
    batches,
    { geometry: surface.geometry, map: surface.map, layers: surface.layers, outline: outlineGeometry, ...look },
    isDeleting ? undefined : meshRef,
  )

  const { scale, px, py, rz } = useHoldSpring({
    holdId: hold.id,
    visualScale: visual.scale,
    isDeleting,
    posX,
    posY,
    rotationZ,
    onLeft: onLeft ?? (() => removeHold(hold.id)),
  })

  return (
    <animated.group position-x={px} position-y={py} position-z={posZ}>
      {/* Invisible hit sphere — captures all pointer events reliably */}
      <mesh
        visible={false}
        position={[hitCenter.x, hitCenter.y, hitCenter.z]}
        userData={hitAreaTag(hold)}
        onPointerDown={onPointerDown}
        onPointerEnter={onPointerEnter}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        <sphereGeometry args={[hitRadius, 8, 8]} />
      </mesh>

      {batches ? (
        <animated.mesh
          ref={proxyRef}
          geometry={surface.geometry}
          rotation-z={rz}
          scale={scale}
          layers={HOLD_PROXY_LAYERS}
          material={HOLD_PROXY_MATERIAL}
          raycast={() => null}
        />
      ) : (
        <HoldOwnMesh
          meshRef={isDeleting ? undefined : meshRef}
          surface={surface}
          outline={outlineGeometry}
          rotationZ={rz}
          scale={scale}
          flatShading={flatShading}
          gripTexture={gripTexture}
          {...look}
        />
      )}

      {/* A volume's own holds share its turn and its grow, so they never lag
          it or sink into it (ADR-018) */}
      {riders && (
        <animated.group rotation-z={rz} scale={scale}>
          {riders}
        </animated.group>
      )}
    </animated.group>
  )
}
