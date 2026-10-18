import { describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import * as THREE from 'three'
import { HoldInstanceBatches } from '../../utils/holdInstanceBatches'
import type { HoldInstanceAppearance } from '../../utils/holdInstanceSlots'
import { useHoldInstance } from '../useHoldInstance'

const invalidate = vi.fn()
vi.mock('@react-three/fiber', () => ({
  useThree: (select: (state: { invalidate: () => void }) => unknown) => select({ invalidate }),
}))

const geometry = new THREE.BoxGeometry()
const outline = new THREE.BoxGeometry()
const green = new THREE.Color('#25E712')

function appearance(overrides: Partial<HoldInstanceAppearance> = {}): HoldInstanceAppearance {
  return { geometry, map: null, layers: [], outline, color: green, emissive: '#ffffff', emissiveIntensity: 0, opacity: 1, fade: 1, ...overrides }
}

function setup() {
  const panel = new THREE.Group()
  const root = new THREE.Group()
  panel.add(root)
  const batches = new HoldInstanceBatches(root, () => new THREE.MeshBasicMaterial())
  const proxy = new THREE.Mesh(geometry)
  panel.add(proxy)
  return { root, batches, proxy }
}

const meshCount = (root: THREE.Group) => root.children.length

describe('useHoldInstance', () => {
  it('draws the hold through the batches once its stand-in mounts, and stops on unmount', () => {
    const { root, batches, proxy } = setup()
    const { result, unmount } = renderHook(() => useHoldInstance(batches, appearance()))

    act(() => result.current(proxy))
    expect(meshCount(root)).toBe(2)

    unmount()
    expect(meshCount(root)).toBe(0)
  })

  it('re-sends nothing when the hold re-renders unchanged, as every hold does during a drag', () => {
    const { batches, proxy } = setup()
    const color = new THREE.Color('#25E712')
    const { result, rerender } = renderHook(() => useHoldInstance(batches, appearance({ color })))
    act(() => result.current(proxy))
    const attached = vi.spyOn(batches, 'attach')
    invalidate.mockClear()

    rerender()
    rerender()

    expect(attached).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('asks for a frame when the look changes', () => {
    const { batches, proxy } = setup()
    let look = appearance()
    const { result, rerender } = renderHook(() => useHoldInstance(batches, look))
    act(() => result.current(proxy))
    invalidate.mockClear()

    look = appearance({ color: '#EF4444', emissive: '#EF4444', emissiveIntensity: 1.2 })
    rerender()

    expect(invalidate).toHaveBeenCalled()
  })

  it('registers the stand-in where box selection looks, and takes it back', () => {
    const { batches, proxy } = setup()
    const registry = new Map<string, THREE.Mesh>()
    const meshRef = (mesh: THREE.Mesh | null) => {
      if (mesh) registry.set('a', mesh)
      else registry.delete('a')
    }
    const { result, unmount } = renderHook(() => useHoldInstance(batches, appearance(), meshRef))

    act(() => result.current(proxy))
    expect(registry.get('a')).toBe(proxy)

    unmount()
    expect(registry.has('a')).toBe(false)
  })

  it('draws nothing without batches, leaving the hold to draw itself', () => {
    const { root, proxy } = setup()
    const { result } = renderHook(() => useHoldInstance(null, appearance()))

    act(() => result.current(proxy))

    expect(meshCount(root)).toBe(0)
  })
})
