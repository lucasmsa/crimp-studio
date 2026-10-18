import * as THREE from 'three'
import { animated, type SpringValue } from '@react-spring/three'
import { colors } from '@/lib/colors'
import { getToonGradientMap } from '@/lib/three/toon'
import { SCENE_STYLE, toonConfig } from '../config/sceneStyleConfig'
import type { HoldSurfaceLayer } from '../hooks/useHoldSurface'
import { HoldSurfaceLayers } from './HoldSurfaceLayers'

interface HoldOwnMeshProps {
  meshRef?: React.Ref<THREE.Mesh>
  surface: { geometry: THREE.BufferGeometry; map: THREE.Texture | null; layers: HoldSurfaceLayer[] }
  outline: THREE.BufferGeometry | null
  rotationZ: SpringValue<number>
  scale: SpringValue<number>
  flatShading: boolean
  gripTexture: THREE.Texture | null
  color: THREE.ColorRepresentation
  emissive: THREE.ColorRepresentation
  emissiveIntensity: number
  opacity: number
  fade: number
}

/**
 * A hold that draws itself, with its own material, layers and ink hull: in
 * the thumbnail studio, on a falling offcut, and under the standard rig.
 * Holds on a panel are drawn by its batches instead (HoldInstanceScope).
 */
export function HoldOwnMesh({
  meshRef, surface, outline, rotationZ, scale, flatShading, gripTexture, color, emissive, emissiveIntensity, opacity, fade,
}: HoldOwnMeshProps) {
  return (
    <animated.mesh
      ref={meshRef}
      geometry={surface.geometry}
      rotation-z={rotationZ}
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
            color={color}
            map={surface.map}
            gradientMap={getToonGradientMap(toonConfig.gradientSteps)}
            emissive={emissive}
            emissiveIntensity={emissiveIntensity}
            transparent={opacity < 1}
            opacity={opacity}
          />
          <HoldSurfaceLayers
            layers={surface.layers}
            color={color}
            emissive={emissive}
            emissiveIntensity={emissiveIntensity}
            opacity={opacity}
            fade={fade}
          />
          {/* Inverted hull baked along smoothed normals for a uniform stroke.
              Every hold keeps it: without the stroke an unfocused hold stops
              looking like a hold at all, which is worse than looking sharp */}
          <mesh geometry={outline!} raycast={() => null}>
            <meshBasicMaterial color={colors.scene.outline} side={THREE.BackSide} />
          </mesh>
        </>
      ) : (
        <meshStandardMaterial
          color={color}
          roughness={0.75}
          metalness={0.05}
          flatShading={flatShading}
          bumpMap={gripTexture ?? undefined}
          bumpScale={gripTexture ? 1.0 : 0}
          roughnessMap={gripTexture ?? undefined}
          emissive={emissive}
          emissiveIntensity={emissiveIntensity}
          transparent={opacity < 1}
          opacity={opacity}
        />
      )}
    </animated.mesh>
  )
}
