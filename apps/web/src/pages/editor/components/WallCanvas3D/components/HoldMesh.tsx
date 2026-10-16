import { useMemo } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { animated, useSpring } from '@react-spring/three'
import type { Hold } from '@/stores/wallStore'
import { useWallStore } from '@/stores/wallStore'
import { colors } from '@/lib/colors'
import { useSceneRoom } from '../hooks/useSceneRoom'
import { createGripTexture } from '../utils/holdGeometry'
import { getToonGradientMap } from '@/lib/three/toon'
import { createOutlineGeometry } from '@/lib/three/outline'
import { computeHitCenter, computeHitRadius } from '../utils/holdHitArea'
import { holdGeometryConfigs } from '../config/holdGeometryConfig'
import { getHoldVisualState } from '../config/holdVisualConfig'
import { SCENE_STYLE, toonConfig } from '../config/sceneStyleConfig'
import { CM_TO_M, HOLD_EMBED_DEPTH } from '@crimp-studio/wall-geometry'
import { useHoldHover } from '../hooks/useHoldHover'
import { useReportCollisionBox } from '../hooks/useReportCollisionBox'
import { useHoldSurface } from '../hooks/useHoldSurface'
import { HoldSurfaceLayers } from './HoldSurfaceLayers'

/** How far a hold on an unfocused panel fades toward the background */
const DIM_AMOUNT = 0.45

/* Shared grip texture — created once, reused across all holds */
let sharedGripTexture: THREE.CanvasTexture | null = null
function getGripTexture(): THREE.CanvasTexture {
  if (!sharedGripTexture) sharedGripTexture = createGripTexture()
  return sharedGripTexture
}

export interface HoldMeshProps {
  hold: Hold
  meshRef?: React.Ref<import('three').Mesh>
  geometry: THREE.BufferGeometry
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
}

/**
 * Shared visual for a hold on the wall: hit sphere, spring animations, and
 * the textured mesh. Geometry comes pre-built (procedural or GLB-backed)
 * with its back face at z=0.
 */
export function HoldMesh({
  hold,
  meshRef,
  geometry,
  flatShading,
  isSelected,
  isBlocking,
  isDimmed = false,
  isDeleting = false,
  onLeft,
  isDraggingAny,
  onPointerDown,
}: HoldMeshProps) {
  const { isHovered, onPointerEnter, onPointerLeave } = useHoldHover(isDraggingAny)
  const room = useSceneRoom()
  const removeHold = useWallStore((s) => s.removeHold)

  const baseColor = hold.color ?? colors.holds[hold.type]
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

  useReportCollisionBox(hold, geometry)
  const surface = useHoldSurface(hold, geometry)

  /* GLB hold geometry is STL-derived and has no UVs; sampling the grip maps
     without them corrupts the shading (flat plastic look, black under some
     rigs). Only procedural geometries get the grip texture. */
  const hasUVs = geometry.hasAttribute('uv')
  const gripTexture = useMemo(() => (hasUVs ? getGripTexture() : null), [hasUVs])
  /* minZ must clear HOLD_EMBED_DEPTH: the hold sits that far into the wall,
     so a hull floor below it is depth-culled and the stroke detaches wherever
     the silhouette relies on the base ring (bulging holds, upper contours) */
  const outlineGeometry = useMemo(
    () =>
      SCENE_STYLE === 'toon'
        ? createOutlineGeometry(geometry, toonConfig.holdOutline, {
            minZ: HOLD_EMBED_DEPTH + 0.002,
          })
        : null,
    [geometry],
  )
  const hitRadius = useMemo(() => computeHitRadius(geometry), [geometry])
  const hitCenter = useMemo(() => computeHitCenter(geometry), [geometry])

  const posX = hold.u * CM_TO_M
  const posY = hold.v * CM_TO_M
  /* Face frames put the surface at local z=0, so the hold only clears the
     embed depth; the panel itself extrudes backwards behind it */
  const posZ = -HOLD_EMBED_DEPTH + config.zOffset

  const rotationZ = THREE.MathUtils.degToRad(hold.rotation ?? 0)

  const { scale, px, py, rz } = useSpring({
    /* Delete: plain shrink to zero, then remove on rest */
    scale: isDeleting ? 0 : visual.scale,
    rz: rotationZ,
    px: posX,
    py: posY,
    /* A hold mounts by growing in. One mounted already leaving, which is a
       hold history just took off the wall, starts full size and shrinks */
    from: { scale: isDeleting ? visual.scale : 0, px: posX, py: posY, rz: rotationZ },
    /* Snappy spring; the delete shrink clamps so scale never overshoots
       below zero (which flips the mesh inside-out for a frame) */
    config: (key: string) =>
      key === 'scale' && isDeleting
        ? { tension: 300, friction: 26, clamp: true }
        : { tension: 300, friction: 15 },
    immediate: (key: string) => (key === 'px' || key === 'py') && isDraggingAny.current,
    onRest: () => {
      if (!isDeleting) return
      if (onLeft) onLeft()
      else removeHold(hold.id)
    },
  })

  return (
    <animated.group position-x={px} position-y={py} position-z={posZ}>
      {/* Invisible hit sphere — captures all pointer events reliably */}
      <mesh
        visible={false}
        position={[hitCenter.x, hitCenter.y, hitCenter.z]}
        onPointerDown={onPointerDown}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
      >
        <sphereGeometry args={[hitRadius, 8, 8]} />
      </mesh>

      {/* Visible hold mesh */}
      <animated.mesh
        ref={isDeleting ? undefined : meshRef}
        geometry={surface.geometry}
        rotation-z={rz}
        scale={scale}
        castShadow
        receiveShadow
        raycast={() => null}
      >
        {SCENE_STYLE === 'toon' ? (
          <>
            {/* Keyed on the map: three compiles a material with or without one,
                so gaining a texture needs a new material, not a new prop */}
            <meshToonMaterial
              key={surface.map ? surface.map.uuid : 'untextured'}
              color={visual.colorOverride ?? holdColor}
              map={surface.map}
              gradientMap={getToonGradientMap(toonConfig.gradientSteps)}
              emissive={visual.colorOverride ?? '#ffffff'}
              emissiveIntensity={visual.emissiveIntensity}
              transparent={visual.opacity < 1}
              opacity={visual.opacity}
            />
            <HoldSurfaceLayers
              layers={surface.layers}
              color={visual.colorOverride ?? holdColor}
              emissive={visual.colorOverride ?? '#ffffff'}
              emissiveIntensity={visual.emissiveIntensity}
              opacity={visual.opacity}
              fade={isDimmed ? 1 - DIM_AMOUNT : 1}
            />
            {/* Inverted hull baked along smoothed normals for a uniform stroke.
                Every hold keeps it: without the stroke an unfocused hold stops
                looking like a hold at all, which is worse than looking sharp */}
            <mesh geometry={outlineGeometry!} raycast={() => null}>
              <meshBasicMaterial color={colors.scene.outline} side={THREE.BackSide} />
            </mesh>
          </>
        ) : (
          <meshStandardMaterial
            color={visual.colorOverride ?? holdColor}
            roughness={0.75}
            metalness={0.05}
            flatShading={flatShading}
            bumpMap={gripTexture ?? undefined}
            bumpScale={gripTexture ? 1.0 : 0}
            roughnessMap={gripTexture ?? undefined}
            emissive={visual.colorOverride ?? '#ffffff'}
            emissiveIntensity={visual.emissiveIntensity}
            transparent={visual.opacity < 1}
            opacity={visual.opacity}
          />
        )}
      </animated.mesh>
    </animated.group>
  )
}
