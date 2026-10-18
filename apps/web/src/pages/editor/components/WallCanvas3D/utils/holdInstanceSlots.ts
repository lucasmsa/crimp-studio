import * as THREE from 'three'
import type { HoldSurfaceLayer } from '../hooks/useHoldSurface'
import type { InstanceLook, SlotRequest } from './holdInstanceBatches'

const WHITE = new THREE.Color('#ffffff')

export interface HoldInstanceAppearance {
  /** What the hold's own mesh would draw */
  geometry: THREE.BufferGeometry
  map: THREE.Texture | null
  layers: HoldSurfaceLayer[]
  outline: THREE.BufferGeometry | null
  /** The hold's colour as drawn, already dimmed or overridden */
  color: THREE.ColorRepresentation
  emissive: THREE.ColorRepresentation
  emissiveIntensity: number
  opacity: number
  /** Chalk on an unfocused panel fades with the hold rather than staying bright */
  fade: number
}

/**
 * The draws one hold asks of its panel's batches: its body, its ink hull and
 * each finish or chalk layer, with the uniforms each of those meshes had as
 * the instance's look (HoldMesh, HoldSurfaceLayers).
 */
export function holdInstanceSlots(appearance: HoldInstanceAppearance): SlotRequest[] {
  const { geometry, map, layers, outline, color, emissive, emissiveIntensity, opacity, fade } = appearance
  const look = (diffuse: THREE.ColorRepresentation, layerOpacity: number): InstanceLook => ({
    diffuse: new THREE.Color(diffuse),
    emissive: new THREE.Color(emissive),
    emissiveIntensity,
    opacity: layerOpacity,
  })

  const slots: SlotRequest[] = [
    { spec: { kind: 'body', geometry, map, transparent: opacity < 1, order: 0 }, look: look(color, opacity) },
  ]
  if (outline) {
    slots.push({ spec: { kind: 'outline', geometry: outline, map: null, transparent: false, order: 0 }, look: look(color, 1) })
  }
  for (const layer of layers) {
    const layerOpacity = layer.opacity * opacity * (layer.tinted ? 1 : fade)
    const transparent = layerOpacity < 1
    slots.push({
      spec: { kind: 'layer', geometry: layer.geometry, map: layer.map, transparent, order: layerOrder(layer, transparent) },
      look: look(layer.tinted ? color : WHITE, layerOpacity),
    })
  }
  return slots
}

/** Grip-side see-through layers go on after full-coverage ones: heavy chalk over the haze */
export function layerOrder(layer: HoldSurfaceLayer, transparent: boolean): number {
  return transparent && layer.part === 'grip' ? 1 : 0
}
