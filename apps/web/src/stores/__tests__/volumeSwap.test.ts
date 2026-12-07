import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { CM_TO_M, createRootFaceTree, discFitsOutline, faceMount, seatedFootprintRadius } from '@crimp-studio/wall-geometry'
import { useWallStore, type Hold } from '../wallStore'
import { undo } from '../wallHistory'
import { planSwap } from '../utils/volumeSwap'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { volumeFacet, volumeFacets } from '@/pages/editor/components/WallCanvas3D/utils/volumeFacets'
import { VOLUME_SHAPES, volumeVariant } from '@/pages/editor/config/volumeFamilies'
import { MIN_HOLD_SIZE } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'

const state = () => useWallStore.getState()
const FACES = createRootFaceTree(300, 500, '#E8D5B7')
const ROOT = FACES.rootId
const CRIMP = measureHoldFootprint('crimp', 'bh_5x5_01', 10)

function volumeHold(id: string, variant: string, u: number, v: number): Hold {
  return { id, type: 'volume', variant, mount: faceMount(ROOT), u, v, size: 10, collisionBox: measureHoldFootprint('volume', variant, 10) }
}

function crimp(id: string, volumeId: string, facet: number, u = 0, v = 0): Hold {
  return { id, type: 'crimp', variant: 'bh_5x5_01', mount: { kind: 'volume', volumeId, facet }, u, v, size: 10, collisionBox: CRIMP }
}

function seed(holds: Hold[]) {
  useWallStore.setState({
    wall: { id: 'test', name: 'My Wall', width: 300, height: 500, faces: FACES, holds, problems: [] },
    selectedHoldIds: [], selectedFaceId: null, placedHoldId: null, deletingHoldIds: [], blockingHoldIds: [],
    heldHolds: [], leavingHolds: [], drawnSeam: null, justCut: null, leavingPanels: [], lastEdit: null,
    editorMode: 'holds', selectedHoldType: 'crimp',
  })
  useWallStore.temporal.getState().clear()
}

const holdById = (id: string) => state().wall.holds.find((hold) => hold.id === id)

/** Where a hold on a volume sits in the volume's own frame, metres */
function pointOnVolume(volume: Hold, hold: Hold): THREE.Vector3 {
  if (hold.mount.kind !== 'volume') throw new Error('not on a volume')
  const { frame } = volumeFacet(volume, hold.mount.facet)!
  return new THREE.Vector3(hold.u * CM_TO_M, hold.v * CM_TO_M, 0).applyQuaternion(frame.quaternion).add(frame.origin)
}

const outward = (facet: ReturnType<typeof volumeFacets>[number]) => new THREE.Vector3(0, 0, 1).applyQuaternion(facet.frame.quaternion).z
const topOf = (variant: string) =>
  volumeFacets({ type: 'volume', variant, size: 10 }).reduce((best, facet) => (outward(facet) > outward(best) ? facet : best)).index

describe('a volume swap re-seats the holds bolted to it (ADR-018)', () => {
  beforeEach(() => seed([volumeHold('box', 'vol_box', 150, 300), crimp('top', 'box', topOf('vol_box'), 1, -1)]))

  it('keeps a hold where it was on the volume through a family swap', () => {
    const before = pointOnVolume(holdById('box')!, holdById('top')!)

    state().setHoldsFamily(['box'], 'fibreglass')

    const after = pointOnVolume(holdById('box')!, holdById('top')!)
    expect(holdById('box')!.variant).toBe('vol_glass_box')
    expect(holdById('top')!.mount).toMatchObject({ kind: 'volume', volumeId: 'box', facet: topOf('vol_glass_box') })
    expect(after.distanceTo(before)).toBeLessThan(0.01)
  })

  it('takes every hold off a swap to Macro, and one undo brings the volume and its holds back', () => {
    const before = state().wall.holds

    state().setHoldsFamily(['box'], 'macro')

    expect(holdById('box')!.variant).toBe('vol_macro_box')
    expect(holdById('top')).toBeUndefined()

    undo()

    expect(state().wall.holds).toEqual(before)
  })

  it('says how many holds a swap would take off before it is made, without making it', () => {
    const wall = state().wall
    const swapped = { ...holdById('box')!, variant: 'vol_macro_box' }

    const plan = planSwap(wall.faces, wall.holds, [swapped])

    expect(plan.droppedHoldIds).toEqual(['top'])
    expect(plan.clear).toBe(true)
    expect(state().wall).toBe(wall)
  })

  it('never leaves a hold on a facet the new model lacks, or hanging off the one it lands on', () => {
    const variants = VOLUME_SHAPES.flatMap((shape) => (['plywood', 'fibreglass'] as const).map((family) => volumeVariant(family, shape)))
    const small = measureHoldFootprint('crimp', 'bh_5x5_01', MIN_HOLD_SIZE)
    const failures: string[] = []
    let swaps = 0
    let riders = 0
    for (const from of variants) {
      /* Only facets a small crimp fits at the middle of, so every hold starts out legal */
      const facets = volumeFacets({ type: 'volume', variant: from, size: 10 })
        .filter((facet) => discFitsOutline([...facet.polygon], 0, 0, seatedFootprintRadius(small)))
      for (const to of variants.filter((variant) => variant !== from)) {
        seed([volumeHold('vol', from, 150, 300), ...facets.map((facet) => ({ ...crimp(`on${facet.index}`, 'vol', facet.index), size: MIN_HOLD_SIZE, collisionBox: small }))])

        state().setHoldsVariant(['vol'], to)
        if (holdById('vol')!.variant !== to) continue
        swaps++

        for (const hold of state().wall.holds) {
          if (hold.mount.kind !== 'volume') continue
          riders++
          const facet = volumeFacet(holdById('vol')!, hold.mount.facet)
          if (!facet || !discFitsOutline([...facet.polygon], hold.u, hold.v, seatedFootprintRadius(hold.collisionBox!) - 1e-6)) {
            failures.push(`${from} to ${to}: ${hold.id} on facet ${hold.mount.facet}`)
          }
        }
      }
    }

    expect(swaps).toBe(variants.length * (variants.length - 1))
    expect(riders).toBeGreaterThan(swaps)
    expect(failures).toEqual([])
  })
})
