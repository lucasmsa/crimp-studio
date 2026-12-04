import * as THREE from 'three'
import { CM_TO_M } from '@crimp-studio/wall-geometry'
import type { GroupPosition, Hold } from '@/stores/wallStore'
import { wallPlacements } from '@/stores/utils/holdMounts'
import { isHoldProxy } from './holdProxy'
import { facetOnWallUnderRay } from './facetHit'
import { seatedBoltWorld } from './seatedHolds'
import { BOLT_PITCH_M } from './placementGlow'

export interface SelectionRectangle {
  start: { x: number; y: number }
  end: { x: number; y: number }
}

interface HoldBoxSelectionOptions {
  rectangle: SelectionRectangle
  camera: THREE.Camera
  canvasSize: { width: number; height: number }
  holdMeshes: ReadonlyMap<string, THREE.Mesh>
  panelMeshes: Iterable<THREE.Mesh>
}

type HoldPointSelectionOptions = Omit<HoldBoxSelectionOptions, 'rectangle'> & {
  point: { x: number; y: number }
}

const EPSILON = 1e-7

export function normalizeSelectionRectangle({ start, end }: SelectionRectangle) {
  return {
    left: Math.min(start.x, end.x),
    top: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  }
}

/** Canvas-local CSS pixels; registries contain rendered meshes, without leaving holds or hit areas. */
export function selectVisibleHoldCenters({
  rectangle, camera, canvasSize, holdMeshes, panelMeshes,
}: HoldBoxSelectionOptions): string[] {
  if (canvasSize.width <= 0 || canvasSize.height <= 0) return []

  camera.updateWorldMatrix(true, false)
  const bounds = normalizeSelectionRectangle(rectangle)
  const holds = [...holdMeshes].filter(([, mesh]) => isRendered(mesh, camera))
  const occluders = [...panelMeshes, ...holds.map(([, mesh]) => mesh)]
    .filter((mesh) => isRendered(mesh, camera))

  const raycaster = new THREE.Raycaster()
  const selected: string[] = []

  for (const [id, mesh] of holds) {
    const center = worldGeometryCenter(mesh)
    if (!center) continue
    const projected = center.clone().project(camera)
    if (!insideCamera(projected)) continue

    const x = (projected.x + 1) * canvasSize.width / 2
    const y = (1 - projected.y) * canvasSize.height / 2
    if (x < bounds.left - EPSILON || x > bounds.left + bounds.width + EPSILON ||
      y < bounds.top - EPSILON || y > bounds.top + bounds.height + EPSILON) continue

    raycaster.setFromCamera(new THREE.Vector2(projected.x, projected.y), camera)
    // A center is usually inside the solid. Its front surface, not its center,
    // determines whether another hold or a wall actually covers it.
    const ownDistance = firstVisibleHit(mesh, raycaster, camera) ?? raycaster.ray.origin.distanceTo(center)
    const occluded = occluders.some((other) => other !== mesh &&
      (firstVisibleHit(other, raycaster, camera) ?? Infinity) < ownDistance - EPSILON)
    // The center ray can run down a bolt hole to a floor that sits behind the
    // wall face. Any point of the hold's own surface left in view settles it.
    if (!occluded || someSurfacePointInView(mesh, occluders, camera)) selected.push(id)
  }

  return selected
}

/** Enough surface samples to find the rim of a hold whose middle is hidden */
const SURFACE_SAMPLES = 64
/** A sample this close behind another surface is that surface, not hidden by it (metres) */
const SURFACE_TOLERANCE = 1e-4

function someSurfacePointInView(mesh: THREE.Mesh, occluders: THREE.Mesh[], camera: THREE.Camera): boolean {
  const positions = mesh.geometry.getAttribute('position')
  if (!positions) return false
  const raycaster = new THREE.Raycaster()
  const point = new THREE.Vector3()
  const stride = Math.max(1, Math.floor(positions.count / SURFACE_SAMPLES))
  for (let index = 0; index < positions.count; index += stride) {
    point.fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld)
    const projected = point.clone().project(camera)
    if (!insideCamera(projected)) continue
    raycaster.setFromCamera(new THREE.Vector2(projected.x, projected.y), camera)
    const distance = raycaster.ray.origin.distanceTo(point)
    const hidden = occluders.some((other) => other !== mesh &&
      (firstVisibleHit(other, raycaster, camera) ?? Infinity) < distance - SURFACE_TOLERANCE)
    if (!hidden) return true
  }
  return false
}

/** How far around a tap to look when the tap itself lands in a bolt hole, in px */
const BOLT_HOLE_RADIUS_PX = 5
const BOLT_HOLE_SAMPLES = 8

/**
 * Tap picking uses the visible silhouette, while drag selection uses centers.
 * A tap dead on a hold's bolt hole sees through it to the wall, so a miss
 * looks a few pixels around before giving up.
 */
export function selectVisibleHoldAtPoint({
  point, camera, canvasSize, holdMeshes, panelMeshes,
}: HoldPointSelectionOptions): string | null {
  if (canvasSize.width <= 0 || canvasSize.height <= 0 ||
    point.x < 0 || point.x > canvasSize.width || point.y < 0 || point.y > canvasSize.height) return null

  camera.updateWorldMatrix(true, false)
  const panels = [...panelMeshes]
  const direct = visibleHoldAt(point, camera, canvasSize, holdMeshes, panels)
  if (direct) return direct
  for (let index = 0; index < BOLT_HOLE_SAMPLES; index++) {
    const angle = (index / BOLT_HOLE_SAMPLES) * Math.PI * 2
    const around = {
      x: point.x + Math.cos(angle) * BOLT_HOLE_RADIUS_PX,
      y: point.y + Math.sin(angle) * BOLT_HOLE_RADIUS_PX,
    }
    const hit = visibleHoldAt(around, camera, canvasSize, holdMeshes, panels)
    if (hit) return hit
  }
  return null
}

function visibleHoldAt(
  point: { x: number; y: number },
  camera: THREE.Camera,
  canvasSize: { width: number; height: number },
  holdMeshes: ReadonlyMap<string, THREE.Mesh>,
  panelMeshes: THREE.Mesh[],
): string | null {
  const raycaster = new THREE.Raycaster()
  raycaster.setFromCamera(new THREE.Vector2(
    point.x / canvasSize.width * 2 - 1,
    1 - point.y / canvasSize.height * 2,
  ), camera)

  let selected: string | null = null
  let closest = Infinity
  for (const [id, mesh] of holdMeshes) {
    if (!isRendered(mesh, camera)) continue
    const distance = firstVisibleHit(mesh, raycaster, camera)
    if (distance !== undefined && distance < closest) {
      closest = distance
      selected = id
    }
  }
  if (selected === null) return null

  for (const mesh of panelMeshes) {
    if (!isRendered(mesh, camera)) continue
    if ((firstVisibleHit(mesh, raycaster, camera) ?? Infinity) < closest - EPSILON) return null
  }
  return selected
}

function isRendered(mesh: THREE.Mesh, camera: THREE.Camera): boolean {
  /* A batched hold's stand-in is off the camera's layers, but the batch draws it */
  if (!mesh.layers.test(camera.layers) && !isHoldProxy(mesh)) return false
  for (let object: THREE.Object3D | null = mesh; object; object = object.parent) {
    if (!object.visible) return false
  }
  mesh.updateWorldMatrix(true, false)
  // Entering holds start at zero scale; the ring-center fallback must not
  // select geometry that has not yet appeared, including a collapsed parent.
  const determinant = mesh.matrixWorld.determinant()
  if (!Number.isFinite(determinant) || determinant === 0) return false
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  return materials.some(materialIsVisible)
}

function materialIsVisible(material: THREE.Material): boolean {
  return material.visible && (!material.transparent || material.opacity > 0)
}

function worldGeometryCenter(mesh: THREE.Mesh): THREE.Vector3 | null {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
  const box = mesh.geometry.boundingBox
  if (!box || box.isEmpty()) return null
  const center = box.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)
  return center.toArray().every(Number.isFinite) ? center : null
}

function insideCamera(point: THREE.Vector3): boolean {
  return point.toArray().every((coordinate) => Number.isFinite(coordinate) &&
    coordinate >= -1 - EPSILON && coordinate <= 1 + EPSILON)
}

function firstVisibleHit(mesh: THREE.Mesh, raycaster: THREE.Raycaster, camera: THREE.Camera): number | undefined {
  const hits: THREE.Intersection[] = []
  // Hold meshes disable event raycasts in favor of padded hit areas. Selection
  // must inspect the actual geometry, including gaps between neighboring holds.
  THREE.Mesh.prototype.raycast.call(mesh, raycaster, hits)
  let closest = Infinity
  for (const hit of hits) {
    const material = Array.isArray(mesh.material)
      ? mesh.material[hit.face?.materialIndex ?? 0]
      : mesh.material
    if (material && materialIsVisible(material) && insideCamera(hit.point.clone().project(camera))) {
      closest = Math.min(closest, hit.distance)
    }
  }
  return Number.isFinite(closest) ? closest : undefined
}

export interface HoldDragAnchor {
  id: string
  faceId: string
  u: number
  v: number
  screen: { x: number; y: number }
  surfaceMatrix: THREE.Matrix4
  /** Bolted to a volume facet: u and v are on the facet, so it drapes rather than slide with its panel (ADR-018) */
  seated?: boolean
}

/** Snapshot bolt positions once so preview renders cannot accumulate drag error. */
export function holdDragAnchors(
  holds: Array<{ id: string; faceId: string; u: number; v: number }>,
  panelMeshes: ReadonlyMap<string, THREE.Mesh>,
  camera: THREE.Camera,
  canvasSize: { width: number; height: number },
): HoldDragAnchor[] {
  camera.updateWorldMatrix(true, false)
  return holds.flatMap((hold) => {
    const panel = panelMeshes.get(hold.faceId)
    if (!panel) return []
    panel.updateWorldMatrix(true, false)
    const projected = new THREE.Vector3(hold.u * CM_TO_M, hold.v * CM_TO_M, 0)
      .applyMatrix4(panel.matrixWorld).project(camera)
    return [{ ...hold, surfaceMatrix: panel.matrixWorld.clone(), screen: {
      x: (projected.x + 1) * canvasSize.width / 2,
      y: (1 - projected.y) * canvasSize.height / 2,
    } }]
  })
}

/**
 * The selection's anchors for a carry: its holds on panels, and its holds on
 * a volume facet whose volume stays put. A hold whose volume is selected too
 * rides that volume and gets none (ADR-018). Null while a panel a member
 * needs has not mounted, so a carry never moves part of a selection.
 */
export function selectionDragAnchors(
  holds: readonly Hold[],
  selectedIds: readonly string[],
  panelMeshes: ReadonlyMap<string, THREE.Mesh>,
  camera: THREE.Camera,
  canvasSize: CanvasSize,
): HoldDragAnchor[] | null {
  const selected = holds.filter((hold) => selectedIds.includes(hold.id))
  const onPanels = wallPlacements(selected)
  const loose = selected.filter((hold) => hold.mount.kind === 'volume' && !selectedIds.includes(hold.mount.volumeId))
  const panelAnchors = holdDragAnchors(onPanels, panelMeshes, camera, canvasSize)
  const seatedAnchors = loose.flatMap((hold) => {
    const anchor = seatedDragAnchor(hold, holds, panelMeshes, camera, canvasSize)
    return anchor ? [anchor] : []
  })
  if (panelAnchors.length !== onPanels.length || seatedAnchors.length !== loose.length) return null
  return [...panelAnchors, ...seatedAnchors]
}

function seatedDragAnchor(
  hold: Hold,
  holds: readonly Hold[],
  panelMeshes: ReadonlyMap<string, THREE.Mesh>,
  camera: THREE.Camera,
  canvasSize: CanvasSize,
): HoldDragAnchor | null {
  const mount = hold.mount
  if (mount.kind !== 'volume') return null
  const volume = holds.find((candidate) => candidate.id === mount.volumeId)
  if (volume?.mount.kind !== 'face') return null
  const panel = panelMeshes.get(volume.mount.faceId)
  if (!panel) return null
  panel.updateWorldMatrix(true, false)
  const bolt = seatedBoltWorld(volume, mount.facet, hold.u, hold.v, panel.matrixWorld)
  if (!bolt) return null
  camera.updateWorldMatrix(true, false)
  return {
    id: hold.id, faceId: volume.mount.faceId, u: hold.u, v: hold.v,
    screen: screenOf(bolt, camera, canvasSize), surfaceMatrix: panel.matrixWorld.clone(), seated: true,
  }
}

/**
 * Moves a carried group. Holds on one panel slide together by the pointer's
 * travel measured on that panel, so their real spacing never changes. A hold
 * that would slide off its panel, or one on a volume facet, drapes onto
 * whatever is under its own screen position instead, which is how it crosses
 * a seam. A volume facet in front of the plywood takes it, as it would a hold
 * carried alone, unless the volume is in the carry: `standing` is every hold
 * the carry leaves where it is (ADR-018).
 */
const wholeNuts = (cm: number) => Math.round(cm / (BOLT_PITCH_M * 100)) * BOLT_PITCH_M * 100

export function projectHoldDrag(
  anchors: HoldDragAnchor[],
  delta: { x: number; y: number },
  panelMeshes: ReadonlyMap<string, THREE.Mesh>,
  camera: THREE.Camera,
  canvasSize: { width: number; height: number },
  standing: readonly Hold[] = [],
): GroupPosition[] {
  camera.updateWorldMatrix(true, false)
  const panels = [...panelMeshes].filter(([, mesh]) => isRendered(mesh, camera))
  const facetAt = (screen: { x: number; y: number }) =>
    facetOnWallUnderRay(rayAt(screen, camera, canvasSize).ray, standing, (faceId) => panelMeshes.get(faceId)?.matrixWorld)
  const slides = panelSlides(anchors.filter((anchor) => !anchor.seated), delta, camera, canvasSize)
  return anchors.map((anchor) => {
    const target = { x: anchor.screen.x + delta.x, y: anchor.screen.y + delta.y }
    const slide = anchor.seated ? undefined : slides.get(anchor.faceId)
    if (slide) {
      /* A facet seat stays where the pointer is; only a landing on plywood moves in
         whole T-nuts, so a bolted group stays bolted and keeps its shape (ADR-025) */
      const u = anchor.u + slide.u
      const v = anchor.v + slide.v
      const world = new THREE.Vector3(u * CM_TO_M, v * CM_TO_M, 0).applyMatrix4(anchor.surfaceMatrix)
      const screen = screenOf(world.clone(), camera, canvasSize)
      const facet = facetAt(screen)
      if (facet && facet.distance < world.distanceTo(rayAt(screen, camera, canvasSize).ray.origin)) {
        return seatedPosition(anchor.id, facet, standing)
      }
      if (plywoodUnder(screen, panels, camera, canvasSize)?.faceId === anchor.faceId) {
        return { id: anchor.id, faceId: anchor.faceId, u: anchor.u + wholeNuts(slide.u), v: anchor.v + wholeNuts(slide.v), onWall: true }
      }
    }
    return drapeAnchor(anchor, target, panels, camera, canvasSize, facetAt(target), standing)
  })
}

type FacetUnder = NonNullable<ReturnType<typeof facetOnWallUnderRay>>

function seatedPosition(id: string, facet: FacetUnder, standing: readonly Hold[]): GroupPosition {
  const volume = standing.find((hold) => hold.id === facet.volumeId)
  const faceId = volume?.mount.kind === 'face' ? volume.mount.faceId : ''
  return { id, faceId, u: facet.hit.u, v: facet.hit.v, onWall: true, seat: { volumeId: facet.volumeId, facet: facet.hit.index } }
}

type CanvasSize = { width: number; height: number }

/** How far the pointer's travel moves things on each panel, in that panel's cm */
function panelSlides(anchors: HoldDragAnchor[], delta: { x: number; y: number }, camera: THREE.Camera, canvasSize: CanvasSize) {
  const slides = new Map<string, { u: number; v: number }>()
  for (const faceId of new Set(anchors.map((anchor) => anchor.faceId))) {
    const members = anchors.filter((anchor) => anchor.faceId === faceId)
    const from = {
      x: members.reduce((sum, anchor) => sum + anchor.screen.x, 0) / members.length,
      y: members.reduce((sum, anchor) => sum + anchor.screen.y, 0) / members.length,
    }
    const matrix = members[0].surfaceMatrix
    const start = pointOnSurface(from, matrix, camera, canvasSize)
    const end = pointOnSurface({ x: from.x + delta.x, y: from.y + delta.y }, matrix, camera, canvasSize)
    if (start && end) slides.set(faceId, { u: (end.x - start.x) / CM_TO_M, v: (end.y - start.y) / CM_TO_M })
  }
  return slides
}

function rayAt(screen: { x: number; y: number }, camera: THREE.Camera, canvasSize: CanvasSize) {
  const raycaster = new THREE.Raycaster()
  raycaster.setFromCamera(new THREE.Vector2(
    screen.x / canvasSize.width * 2 - 1, 1 - screen.y / canvasSize.height * 2,
  ), camera)
  return raycaster
}

/** Where a screen point lands on a panel's plane, in the panel's own frame (metres) */
function pointOnSurface(screen: { x: number; y: number }, matrix: THREE.Matrix4, camera: THREE.Camera, canvasSize: CanvasSize) {
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0).applyMatrix4(matrix)
  const world = rayAt(screen, camera, canvasSize).ray.intersectPlane(plane, new THREE.Vector3())
  return world?.applyMatrix4(matrix.clone().invert()) ?? null
}

function screenOf(world: THREE.Vector3, camera: THREE.Camera, canvasSize: CanvasSize) {
  const projected = world.project(camera)
  return { x: (projected.x + 1) * canvasSize.width / 2, y: (1 - projected.y) * canvasSize.height / 2 }
}

/** The front face of plywood nearest the camera at a screen point, if any */
function plywoodUnder(screen: { x: number; y: number }, panels: Array<[string, THREE.Mesh]>, camera: THREE.Camera, canvasSize: CanvasSize) {
  const raycaster = rayAt(screen, camera, canvasSize)
  let closest: { faceId: string; mesh: THREE.Mesh; hit: THREE.Intersection } | undefined
  for (const [faceId, mesh] of panels) {
    const hits: THREE.Intersection[] = []
    THREE.Mesh.prototype.raycast.call(mesh, raycaster, hits)
    for (const hit of hits) {
      if (!closest || hit.distance < closest.hit.distance) closest = { faceId, mesh, hit }
    }
  }
  // Slab edges and backs are not mounting surfaces
  if (closest && closest.hit.face && closest.hit.face.normal.z > 0.9 &&
    insideCamera(closest.hit.point.clone().project(camera))) return closest
  return null
}

/** Puts one anchor on the facet or plywood nearest the camera under its screen position, or keeps a red ghost on its own plane */
function drapeAnchor(
  anchor: HoldDragAnchor,
  screen: { x: number; y: number },
  panels: Array<[string, THREE.Mesh]>,
  camera: THREE.Camera,
  canvasSize: CanvasSize,
  facet: FacetUnder | null,
  standing: readonly Hold[],
): GroupPosition {
  const under = plywoodUnder(screen, panels, camera, canvasSize)
  if (facet && (!under || facet.distance <= under.hit.distance)) return seatedPosition(anchor.id, facet, standing)
  if (under) {
    const local = under.mesh.worldToLocal(under.hit.point.clone())
    return { id: anchor.id, faceId: under.faceId, u: local.x / CM_TO_M, v: local.y / CM_TO_M, onWall: true }
  }
  const local = pointOnSurface(screen, anchor.surfaceMatrix, camera, canvasSize)
  return { id: anchor.id, faceId: anchor.faceId, u: local ? local.x / CM_TO_M : anchor.u,
    v: local ? local.y / CM_TO_M : anchor.v, onWall: false }
}
