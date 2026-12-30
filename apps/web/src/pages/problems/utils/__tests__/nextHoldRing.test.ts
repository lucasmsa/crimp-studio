import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { computeFaceTransforms, createRootFaceTree, faceMount } from '@crimp-studio/wall-geometry'
import { holdFramesOn } from '@/pages/editor/components/WallCanvas3D/utils/holdFrames'
import type { Hold } from '@/stores/wallStore'
import { NEXT_HOLD_RING } from '../../config/climberConfig'
import { layRingOn } from '../nextHoldRing'
import { genPlacement } from '../toGenWall'

describe('layRingOn', () => {
  it.each([[0, 0], [30, 0], [-15, 0], [0, 40], [0, -55], [35, 50], [-20, -30]])('lies flat over the hold on a panel leaning %s and turned %s degrees', (lean, turn) => {
    const faces = createRootFaceTree(400, 500, '#E8D5B7')
    const hold: Hold = { id: 'h', type: 'jug', u: 200, v: 200, size: 10, mount: faceMount(faces.rootId) }
    const flat = holdFramesOn([hold], computeFaceTransforms(faces))(hold)!
    const facing = new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(lean), THREE.MathUtils.degToRad(turn), 0, 'YXZ'))
    const placed = genPlacement({ ...flat, quaternion: facing })
    const ring = new THREE.Group(), out = new THREE.Vector3(0, 0, 1).applyQuaternion(facing)

    layRingOn(ring, { id: 'h', type: 'jug', sizeCm: 10, ...placed })

    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(ring.quaternion).angleTo(out)).toBeLessThan(1e-3)
    expect(ring.position.clone().sub(flat.position).dot(out)).toBeCloseTo(NEXT_HOLD_RING.outCm / 100)
  })
})
