import { useEffect } from 'react'
import * as THREE from 'three'
import type { Hold } from '@/stores/wallStore'
import { useWallStore } from '@/stores/wallStore'
import { CM_TO_M } from '@crimp-studio/wall-geometry'
import { measureHoldHull, outlineReach } from '../utils/holdFootprint'

/**
 * Measures the hold's bounding box from its actual geometry (after rotation)
 * and reports it to the store for collision checks. Refines the synchronous
 * estimate made at placement time. A volume keeps colliding as its hull, which
 * comes from the model's data rather than from this mesh.
 */
export function useReportCollisionBox(hold: Hold, geometry: THREE.BufferGeometry): void {
  const reportCollisionBox = useWallStore((s) => s.reportCollisionBox)

  useEffect(() => {
    const rotated = geometry.clone()
    rotated.rotateZ(THREE.MathUtils.degToRad(hold.rotation ?? 0))
    rotated.computeBoundingBox()
    const box = rotated.boundingBox!

    const halfW = Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) / CM_TO_M
    const halfH = Math.max(Math.abs(box.min.y), Math.abs(box.max.y)) / CM_TO_M
    const depth = (box.max.z - box.min.z) / CM_TO_M
    const reach = outlineReach(geometry) / CM_TO_M

    const hull = measureHoldHull(hold.type, hold.variant, hold.size, hold.rotation)

    reportCollisionBox(hold.id, hull ? { halfW, halfH, depth, hull, reach } : { halfW, halfH, depth, reach }, hold.size)
    rotated.dispose()
  }, [geometry, hold.id, hold.rotation, hold.type, hold.variant, hold.size, reportCollisionBox])
}
