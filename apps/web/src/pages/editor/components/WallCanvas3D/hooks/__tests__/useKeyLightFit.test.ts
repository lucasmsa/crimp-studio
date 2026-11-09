import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useKeyLightFit } from '../useKeyLightFit'

const scene = vi.hoisted(() => ({ root: null as THREE.Scene | null, invalidate: vi.fn() }))
vi.mock('@react-three/fiber', () => ({
  useThree: () => ({ scene: scene.root, invalidate: scene.invalidate }),
}))

beforeEach(() => {
  scene.root = new THREE.Scene()
  scene.invalidate = vi.fn()
  useWallStore.getState().replaceWall(createDefaultWall())
})
afterEach(cleanup)

function mountOn(light: THREE.DirectionalLight) {
  return renderHook(() => {
    const ref = useKeyLightFit()
    ref.current = light
    return ref
  })
}

it('puts the key and its target in place and sizes the shadow box to the wall', () => {
  const light = new THREE.DirectionalLight()

  mountOn(light)

  expect(scene.root!.children).toContain(light.target)
  expect(light.position.clone().sub(light.target.position).length()).toBeGreaterThan(0)
  /* A 4 x 5 m wall: half its diagonal plus the margin */
  expect(light.shadow.camera.right).toBeCloseTo(Math.hypot(4, 5, 0.24) / 2 + 0.5, 2)
  expect(scene.invalidate).toHaveBeenCalled()
})

it('refits when the wall grows and lets go of its target on unmount', () => {
  const light = new THREE.DirectionalLight()
  const { rerender, unmount } = mountOn(light)
  const before = light.shadow.camera.right

  const wall = useWallStore.getState().wall
  const root = wall.faces.byId[wall.faces.rootId]
  useWallStore.setState({ wall: { ...wall, width: 1200, faces: { ...wall.faces, byId: { [root.id]: { ...root, outline: [[0, 0], [1200, 0], [1200, 500], [0, 500]] } } } } })
  rerender()

  expect(light.shadow.camera.right).toBeGreaterThan(before)
  unmount()
  expect(scene.root!.children).not.toContain(light.target)
})
