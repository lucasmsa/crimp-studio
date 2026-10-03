import type * as THREE from 'three'
import { getToonGradientMap } from '@/lib/three/toon'
import { toonConfig } from '../config/sceneStyleConfig'
import type { HoldSurfaceLayer } from '../hooks/useHoldSurface'

interface HoldSurfaceLayersProps {
  layers: HoldSurfaceLayer[]
  /** The hold's own colour as drawn, already dimmed or overridden */
  color: THREE.ColorRepresentation
  emissive: THREE.ColorRepresentation
  emissiveIntensity: number
  /** The hold's own opacity, which every layer multiplies */
  opacity: number
  /** Chalk on an unfocused panel fades with the hold rather than staying bright */
  fade: number
}

/**
 * Grit and chalk drawn over the hold on the same triangles. Depth-equal
 * geometry draws over what is under it, and the polygon offset settles any
 * rounding in the layer's favour. Layers never take pointer events
 * or cast shadows: the hold under them already does both.
 */
export function HoldSurfaceLayers({ layers, color, emissive, emissiveIntensity, opacity, fade }: HoldSurfaceLayersProps) {
  return layers.map((layer) => {
    const layerOpacity = layer.opacity * opacity * (layer.tinted ? 1 : fade)
    return (
      <mesh key={layer.key} geometry={layer.geometry} raycast={() => null} receiveShadow>
        <meshToonMaterial
          color={layer.tinted ? color : '#ffffff'}
          map={layer.map}
          gradientMap={getToonGradientMap(toonConfig.gradientSteps)}
          emissive={emissive}
          emissiveIntensity={emissiveIntensity}
          transparent={layerOpacity < 1}
          opacity={layerOpacity}
          depthWrite={layerOpacity >= 1}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
    )
  })
}
