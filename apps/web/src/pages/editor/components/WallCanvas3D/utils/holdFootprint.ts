import type * as THREE from 'three'
import type { CollisionBox, HoldType } from '@/stores/wallStore'
import { getModelScaleFactor, getModelVariant, getModelVariants, measureModelCollisionBox, modelCollisionHull, proceduralHoldScale } from './holdModels'
import type { HoldHull } from '@crimp-studio/wall-geometry'
import { measureCollisionBox } from './holdGeometry'

/**
 * The footprint a hold occupies on its panel. A GLB variant is measured from
 * the model; a type with no model falls back to the procedural geometry, built
 * at the same real footprint.
 */
export function measureHoldFootprint(
  type: HoldType,
  variant: string | undefined,
  size: number,
  rotationDeg = 0,
): CollisionBox {
  const model = getModelVariant(type, variant)

  return model
    ? measureModelCollisionBox(model, type, size, rotationDeg)
    : measureCollisionBox(type, proceduralHoldScale(type, size), rotationDeg)
}

/**
 * The box that contains every model of a type, extent by extent.
 *
 * Not any one model: models of a type are scaled to a common target footprint
 * but keep their own aspect and depth, so the widest is rarely the tallest. A
 * type offered only when this box fits is a type whose every model fits, which
 * is what lets a random roll land anywhere without being refused (ADR-008).
 */
export function measureWorstCaseFootprint(
  type: HoldType,
  size: number,
  rotationDeg = 0,
): CollisionBox {
  const boxes = getModelVariants(type).map((model) =>
    measureHoldFootprint(type, model.variant, size, rotationDeg),
  )
  if (boxes.length === 0) return measureHoldFootprint(type, undefined, size, rotationDeg)

  const reaches = boxes.map((box) => box.reach)
  return {
    halfW: Math.max(...boxes.map((box) => box.halfW)),
    halfH: Math.max(...boxes.map((box) => box.halfH)),
    depth: Math.max(...boxes.map((box) => box.depth)),
    ...(reaches.every((reach) => reach !== undefined) ? { reach: Math.max(...reaches) } : {}),
  }
}

/** What a volume collides as, turned with the hold; undefined for a hold that collides as its box */
export function measureHoldHull(
  type: HoldType,
  variant: string | undefined,
  size: number,
  rotationDeg = 0,
): HoldHull | undefined {
  const model = getModelVariant(type, variant)
  return model ? modelCollisionHull(model, getModelScaleFactor(model, type, size), rotationDeg) : undefined
}

/** How far a geometry's outline seen from the front reaches from its bolt, metres, at any turn (ADR-019) */
export function outlineReach(geometry: THREE.BufferGeometry): number {
  const position = geometry.getAttribute('position')
  let reach = 0
  for (let i = 0; i < position.count; i++) reach = Math.max(reach, Math.hypot(position.getX(i), position.getY(i)))
  return reach
}
