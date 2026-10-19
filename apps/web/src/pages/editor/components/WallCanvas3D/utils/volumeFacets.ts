import * as THREE from 'three'
import { CM_TO_M, facetFrameFromPolygon, outlineArea, type FacetFrame, type Point2 } from '@crimp-studio/wall-geometry'
import type { HoldType } from '@/stores/wallStore'
import { getModelScaleFactor, getModelVariant } from './holdModels'

/** A flat face of a placed volume a hold can be bolted to (ADR-018) */
export interface PlacedFacet {
  /** The number a hold mounted on it stores */
  index: number
  /** In the volume's model frame, at its placed size, before its own turn */
  frame: FacetFrame
  /** The flat part in the facet's own frame, cm, counter-clockwise */
  polygon: Point2[]
}

interface VolumeLike {
  type: HoldType
  variant?: string
  size: number
}

/* One list per model and size, so every hold of the same volume shares it */
const facetsByKey = new Map<string, PlacedFacet[]>()

/**
 * The facets a volume offers holds, at the size it is placed at. Empty for
 * Macro, which has no flat facets, and for anything that is not a modelled
 * volume.
 */
export function volumeFacets(volume: VolumeLike): PlacedFacet[] {
  if (volume.type !== 'volume') return []
  const model = getModelVariant('volume', volume.variant)
  if (!model?.facets?.length) return []

  const scale = getModelScaleFactor(model, 'volume', volume.size)
  const key = `${model.variant}:${scale}`
  const cached = facetsByKey.get(key)
  if (cached) return cached

  const facets = model.facets.map(({ index, normal, polygon }) => {
    const frame = facetFrameFromPolygon(normal, polygon, scale)
    return { index, frame, polygon: inFacetFrame(polygon, frame, scale) }
  })
  facetsByKey.set(key, facets)
  return facets
}

/** One facet of a volume by the number a mounted hold stores */
export function volumeFacet(volume: VolumeLike, index: number): PlacedFacet | undefined {
  return volumeFacets(volume).find((facet) => facet.index === index)
}

/** A measured polygon laid into its facet's frame, in cm, wound counter-clockwise */
function inFacetFrame(polygon: [number, number, number][], frame: FacetFrame, scale: number): Point2[] {
  const toFacet = frame.quaternion.clone().invert()
  const flat = polygon.map(([x, y, z]): Point2 => {
    const local = new THREE.Vector3(x, y, z).multiplyScalar(scale).sub(frame.origin).applyQuaternion(toFacet)
    return [local.x / CM_TO_M, local.y / CM_TO_M]
  })
  return outlineArea(flat) < 0 ? flat.reverse() : flat
}
