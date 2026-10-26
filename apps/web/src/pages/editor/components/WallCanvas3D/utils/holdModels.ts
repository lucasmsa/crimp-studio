import type { CollisionBox, HoldType } from '@/stores/wallStore'
import { holdModelVariants, type HoldModelVariant } from '../config/holdModelConfig.generated'
import { DEFAULT_HOLD_SIZE, holdGeometryConfigs, LEGIBLE_FOOTPRINT_CM, NATIVE_SIZE_TYPES } from '../config/holdGeometryConfig'
import { CM_TO_M, type HoldHull } from '@crimp-studio/wall-geometry'
import { VOLUME_SHAPES, volumeFamilyOf, volumeShapeOf, type VolumeFamily } from '@/pages/editor/config/volumeFamilies'

/**
 * How wide each procedural geometry measures per unit of scale, so the
 * fallback shapes land at the same real footprint the models do.
 */
const PROCEDURAL_FOOTPRINT_FACTORS: Record<HoldType, number> = {
  jug: 4.7,
  crimp: 2.5,
  sloper: 3.3,
  pinch: 3.6,
  pocket: 3.7,
  volume: 3.2,
}

/** The hold's footprint in metres at its size: real, but never below the legible floor */
function targetFootprint(type: HoldType, size: number): number {
  const cm = Math.max(holdGeometryConfigs[type].footprintCm, LEGIBLE_FOOTPRINT_CM)
  return cm * (size / DEFAULT_HOLD_SIZE) * CM_TO_M
}

/** The scale the procedural fallback geometry is built at */
export function proceduralHoldScale(type: HoldType, size: number): number {
  return targetFootprint(type, size) / PROCEDURAL_FOOTPRINT_FACTORS[type]
}

export function getModelVariants(type: HoldType): HoldModelVariant[] {
  return holdModelVariants[type] ?? []
}

/**
 * The models a chip row and a random roll choose among: a volume's own family,
 * in shape order, and every model of any other type, which has no families.
 */
export function getFamilyVariants(type: HoldType, family: VolumeFamily | null): HoldModelVariant[] {
  const variants = getModelVariants(type)
  if (type !== 'volume') return variants
  const shapeRank = (variant: string) => (VOLUME_SHAPES as readonly string[]).indexOf(volumeShapeOf(variant))
  return variants
    .filter((model) => volumeFamilyOf(model.variant) === (family ?? 'plywood'))
    .sort((a, b) => shapeRank(a.variant) - shapeRank(b.variant))
}

/** Every GLB path in the registry */
export function getAllModelPaths(): string[] {
  return Object.values(holdModelVariants).flatMap((variants) => variants.map((v) => v.path))
}

/** One volume family's six models */
export function getFamilyModelPaths(family: VolumeFamily): string[] {
  return getFamilyVariants('volume', family).map((v) => v.path)
}

/**
 * What the editor fetches when it mounts: every small hold and the Plywood
 * volumes, which is what a new wall places. Fibre and Macro wait until a
 * volume's card offers them, or a saved wall draws one.
 */
export function getMountPreloadPaths(): string[] {
  const later = new Set([...getFamilyModelPaths('fibreglass'), ...getFamilyModelPaths('macro')])
  return getAllModelPaths().filter((path) => !later.has(path))
}

export function getModelVariant(type: HoldType, variant?: string): HoldModelVariant | null {
  if (!variant) return null
  return getModelVariants(type).find((v) => v.variant === variant) ?? null
}

/**
 * Deterministically picks a model variant for a new hold from its id,
 * so placement spreads across variants without randomness in the store. A
 * volume stays inside the family it is placed in.
 * Returns undefined for types without models (procedural geometry is used).
 */
export function pickModelVariant(holdId: string, type: HoldType, family: VolumeFamily | null = null): string | undefined {
  const variants = getFamilyVariants(type, family)
  if (variants.length === 0) return undefined
  return variants[hashHoldId(holdId) % variants.length].variant
}

/** A stable non-negative number for a hold id, for spreading holds over a fixed set */
export function hashHoldId(holdId: string): number {
  let hash = 0
  for (const char of holdId) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0
  }
  return Math.abs(hash)
}

/**
 * Uniform scale factor that brings a model's native XY footprint to the
 * hold's target on-wall footprint.
 */
export function getModelScaleFactor(model: HoldModelVariant, type: HoldType, size: number): number {
  if (NATIVE_SIZE_TYPES.has(type)) return size / DEFAULT_HOLD_SIZE
  const nativeFootprint = Math.max(model.sizeMeters[0], model.sizeMeters[1])
  return targetFootprint(type, size) / nativeFootprint
}

/**
 * Collision half-extents (cm) for a model-backed hold, computed synchronously
 * from the model's native dimensions. Used by the store at placement time,
 * before the 3D component mounts and reports the measured box.
 */
export function measureModelCollisionBox(
  model: HoldModelVariant,
  type: HoldType,
  size: number,
  rotationDeg = 0,
): CollisionBox {
  const scaleFactor = getModelScaleFactor(model, type, size)
  const halfWMeters = (model.sizeMeters[0] * scaleFactor) / 2
  const halfHMeters = (model.sizeMeters[1] * scaleFactor) / 2

  const rad = (rotationDeg * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))

  const box = {
    halfW: (halfWMeters * cos + halfHMeters * sin) / CM_TO_M,
    halfH: (halfWMeters * sin + halfHMeters * cos) / CM_TO_M,
    depth: (model.sizeMeters[2] * scaleFactor) / CM_TO_M,
    ...(model.reachMeters ? { reach: (model.reachMeters * scaleFactor) / CM_TO_M } : {}),
  }
  const hull = modelCollisionHull(model, scaleFactor, rotationDeg)
  return hull ? { ...box, hull } : box
}

/* One hull per model, scale and turn, so a hold measured twice reports the same
   object and the store can tell nothing changed */
const hullCache = new Map<string, HoldHull>()

/**
 * A volume's collision hull in the hold's frame and in cm: the model's hull
 * scaled like its geometry and turned the way the mesh turns (ADR-018).
 */
export function modelCollisionHull(
  model: HoldModelVariant,
  scaleFactor: number,
  rotationDeg = 0,
): HoldHull | undefined {
  if (!model.hull) return undefined

  const key = `${model.variant}:${scaleFactor}:${rotationDeg}`
  const cached = hullCache.get(key)
  if (cached) return cached

  const rad = (rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const toCm = scaleFactor / CM_TO_M
  const hull: HoldHull = {
    vertices: model.hull.vertices.map(([x, y, z]) =>
      [(x * cos - y * sin) * toCm, (x * sin + y * cos) * toCm, z * toCm] as const),
    faces: model.hull.faces,
  }
  hullCache.set(key, hull)
  return hull
}
