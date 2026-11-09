import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { KEY_LIGHT_DIRECTION, keyLightFit } from '../keyLightFit'

/** A point in the key's shadow camera space: x/y across the box, depth along the light */
function inShadowBox(fit: ReturnType<typeof keyLightFit>, point: THREE.Vector3): boolean {
  const camera = new THREE.OrthographicCamera(-fit.halfSpan, fit.halfSpan, fit.halfSpan, -fit.halfSpan, fit.near, fit.far)
  camera.position.copy(fit.position)
  camera.lookAt(fit.target)
  camera.updateMatrixWorld()
  const local = point.clone().applyMatrix4(camera.matrixWorldInverse)
  return Math.abs(local.x) <= fit.halfSpan && Math.abs(local.y) <= fit.halfSpan && -local.z >= fit.near && -local.z <= fit.far
}

function corners({ min, max }: { min: number[]; max: number[] }, offset: THREE.Vector3): THREE.Vector3[] {
  return [0, 1, 2, 3, 4, 5, 6, 7].map((bits) => new THREE.Vector3(
    bits & 1 ? max[0] : min[0], bits & 2 ? max[1] : min[1], bits & 4 ? max[2] : min[2],
  ).multiplyScalar(0.01).add(offset))
}

describe('keyLightFit', () => {
  it('aims the key at the middle of the wall, from the same raked direction', () => {
    const offset = new THREE.Vector3(-2, -2.5, 0.12)

    const fit = keyLightFit({ min: [0, 0, -24], max: [400, 500, 0] }, offset)

    expect(fit.target.toArray().map((n) => +n.toFixed(6))).toEqual([0, 0, 0])
    expect(fit.position.clone().sub(fit.target).normalize().angleTo(KEY_LIGHT_DIRECTION)).toBeCloseTo(0)
  })

  it.each([
    ['a default wall', { min: [0, 0, -24], max: [400, 500, 0] }],
    ['a 30 m chain bent toward the climber, 8 m tall', { min: [-120, 0, -84], max: [2900, 800, 640] }],
  ])('keeps every corner of %s inside its shadow box', (_, bounds) => {
    const offset = new THREE.Vector3(-1.5, -4, 0.12)

    const fit = keyLightFit(bounds, offset)

    corners(bounds, offset).forEach((corner) => expect(inShadowBox(fit, corner)).toBe(true))
  })
})
