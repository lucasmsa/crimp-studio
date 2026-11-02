import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createRootFaceTree, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { colors } from '@/lib/colors'
import { useWallFaceAppearance } from '../useWallFaceAppearance'

// Canvas texture drawing is the browser boundary; geometry and material colors run normally.
vi.mock('../../utils/wallTexture', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../utils/wallTexture')>(),
  getPlywoodTexture: () => null,
  getBlurredPlywoodTexture: () => null,
}))
beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('colors an invalid candidate independently of selection dimming', () => {
  const tree = createRootFaceTree(400, 500, colors.wall.surface)
  const face = tree.byId[tree.rootId]
  const { result } = renderHook(() => useWallFaceAppearance(face, true, true, null, true))

  const expected = new THREE.Color(face.color).lerp(new THREE.Color(colors.error), 0.5)
  expect(result.current.surfaceColor.equals(expected)).toBe(true)
})

it('builds a generated side from its own outline without an artificial hinge seam', () => {
  const tree = createRootFaceTree(400, 500, colors.wall.surface)
  tree.byId[tree.rootId].shape = { depth: 50, tilt: 0 }
  const side = resolveWallSurfaces(tree).surfaces.find((face) => face.kind === 'side')!

  const { result } = renderHook(() => useWallFaceAppearance(side, false, false, null, false))

  expect(result.current.seam).toBeNull()
  expect(result.current.slab.getAttribute('position').count).toBeGreaterThan(0)
  expect(result.current.surfaceColor.getHexString()).toBe(new THREE.Color(side.color).getHexString())
})

it('disposes rebuilt outline geometry when a preview is replaced', () => {
  const tree = createRootFaceTree(400, 500, colors.wall.surface)
  const face = tree.byId[tree.rootId]
  const { result, rerender } = renderHook(({ panel }) => useWallFaceAppearance(panel, false, false, null, false), {
    initialProps: { panel: face },
  })
  const dispose = vi.spyOn(result.current.outlineGeometry!, 'dispose')

  rerender({ panel: { ...face, outline: face.outline.map(([u, v]) => [u * 0.8, v]) } })

  expect(dispose).toHaveBeenCalledOnce()
})

it('draws a box part as an 18 mm board and a wall panel as its 24 cm slab, a side over its neighbour (ADR-023)', () => {
  const tree = createRootFaceTree(400, 500, colors.wall.surface)
  tree.byId[tree.rootId].shape = { depth: -50, tilt: 0 }
  const resolved = resolveWallSurfaces(tree)
  const side = resolved.surfaces.find((face) => face.kind === 'side')!
  const thickness = (geometry: THREE.BufferGeometry) => {
    geometry.computeBoundingBox()
    return +(geometry.boundingBox!.max.z - geometry.boundingBox!.min.z).toFixed(4)
  }

  const board = renderHook(() => useWallFaceAppearance(side, false, false, null, false, false, 'side')).result.current
  const panel = renderHook(() => useWallFaceAppearance(tree.byId[tree.rootId], false, false, null, false)).result.current

  expect(thickness(board.slab)).toBe(0.018)
  expect(thickness(panel.slab)).toBe(0.24)
  expect(board.drawsOverNeighbour).toBe(true)
  expect(panel.drawsOverNeighbour).toBe(false)
})
