import { expect, it } from 'vitest'
import { createRootFaceTree, holdFitsSurface, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { refitHold } from '../holdRefit'

it('refits a hold against the generated side it belongs to', () => {
  const faces = createRootFaceTree(400, 500, '#ffffff')
  faces.byId[faces.rootId].shape = { depth: 100, taper: 1, tilt: 0 }
  const side = resolveWallSurfaces(faces).surfaces.find((face) => face.id.endsWith(':side:1:0'))!
  const hold: Hold = { id: 'h', type: 'crimp', size: 1, faceId: side.id, u: 0, v: 0 }
  const box = { halfW: 5, halfH: 5, depth: 5 }

  const fitted = refitHold(faces, hold, box)

  expect(fitted.faceId).toBe(side.id)
  expect(fitted.id).toBe(hold.id)
  expect(holdFitsSurface(side, fitted)).toBe(true)
})
