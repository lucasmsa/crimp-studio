import { expect, it } from 'vitest'
import { computeFaceTransforms, createRootFaceTree, faceLocalToWorld, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { panelDepthCue } from '../panelGeometry'

it.each([100, -100])('keeps the depth cue anchored to the original section center for depth %s', (depth) => {
  const tree = createRootFaceTree(400, 500, '#ffffff')
  const owner = tree.byId[tree.rootId]
  owner.angle = 20
  owner.shape = { depth, taper: 0.8, tilt: 15 }
  const structural = computeFaceTransforms(tree)[owner.id]
  const front = resolveWallSurfaces(tree).transforms[owner.id]

  const cue = panelDepthCue(owner, structural, front)!
  const world = cue.map((point) => point.clone().applyQuaternion(front.quaternion).add(front.position))

  expect(world[0].distanceTo(faceLocalToWorld(structural, 200, 250))).toBeLessThan(1e-8)
  expect(world[1].distanceTo(faceLocalToWorld(front, 200, 250))).toBeLessThan(1e-8)
  expect(world[0].distanceTo(world[1])).toBeCloseTo(1)
})

it('omits a depth cue for an unshaped or flat section', () => {
  const tree = createRootFaceTree(400, 500, '#ffffff')
  const owner = tree.byId[tree.rootId]
  const frame = computeFaceTransforms(tree)[owner.id]
  expect(panelDepthCue(owner, frame, frame)).toBeNull()
  expect(panelDepthCue({ ...owner, shape: { depth: 0, taper: 1, tilt: 0 } }, frame, frame)).toBeNull()
})
