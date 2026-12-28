import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Beta, Contacts, GenHold } from '@crimp-studio/route-gen'
import { createRootFaceTree, faceMount } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { climbShapes } from '../climbShapes'
import { toGenWall } from '../toGenWall'
import { serveModelsFromDisk } from './support/modelsFromDisk'

const faces = createRootFaceTree(400, 500, 'face')
const bolted = (id: string, u: number, over: Partial<Hold> = {}): Hold => ({ id, type: 'jug', variant: 'ch1_xs', size: 10, u, v: 150, mount: faceMount(faces.rootId), ...over })
const betaOn = (LH: Hold, RH: Hold): Beta => {
  const [left, right] = toGenWall({ faces, holds: [LH, RH] }).holds as [GenHold, GenHold]
  return { start: { LH: left, RH: right, LF: 'floor', RF: 'floor' } satisfies Contacts, steps: [], cruxIndex: -1 }
}

beforeAll(serveModelsFromDisk)
afterAll(() => {
  THREE.DefaultLoadingManager.setURLModifier(undefined)
  vi.unstubAllGlobals()
})

describe('climbShapes', () => {
  const left = bolted('left', 100), right = bolted('right', 200), spare = bolted('spare', 300)

  it('gives the shapes of the holds the climb touches, new ones included, at their bolts', async () => {
    const beta = betaOn(left, right), shapes = await climbShapes(beta, { faces, holds: [left, spare] }, [right])

    expect(Object.keys(shapes).sort()).toEqual(['left', 'right'])
    shapes.right.frame.at.forEach((value, axis) => expect(value).toBeCloseTo((beta.start.RH as GenHold).position[axis], 3))
  })

  it('sizes and turns a hold as the wall draws it', async () => {
    const wideOf = async (over: Partial<Hold>) => {
      const hold = bolted('left', 100, over), { corners } = (await climbShapes(betaOn(hold, right), { faces, holds: [hold, right] }, [])).left
      const xs = corners.filter((_, i) => i % 3 === 0)
      return Math.max(...xs) - Math.min(...xs)
    }

    expect(await wideOf({})).toBeCloseTo(19, 1)
    expect(await wideOf({ size: 20 })).toBeCloseTo(38, 1)
    expect(await wideOf({ rotation: 90 })).toBeLessThan(17)
  })

  it('leaves out a hold with no model, so the climb still plays', async () => {
    const plain = bolted('left', 100, { variant: undefined })
    expect(Object.keys(await climbShapes(betaOn(plain, right), { faces, holds: [plain, right] }, []))).toEqual(['right'])
  })
})
