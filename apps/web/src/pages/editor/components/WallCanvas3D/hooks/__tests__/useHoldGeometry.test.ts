import { describe, it, expect, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import * as THREE from 'three'
import type { Hold } from '@/stores/wallStore'
import { getModelVariant } from '../../utils/holdModels'
import { useModelHoldGeometry, useProceduralHoldGeometry } from '../useHoldGeometry'
import { faceMount } from '@crimp-studio/wall-geometry'

const scene = new THREE.Group()
scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)))
vi.mock('@react-three/drei', () => ({ useGLTF: () => ({ scene }) }))

const flush = () => Promise.resolve()

function hold(id: string, size = 1): Hold {
  return { id, type: 'crimp', variant: 'bh_5x5_01', mount: faceMount('root'), u: 100, v: 100, size } as Hold
}

const model = getModelVariant('crimp', 'bh_5x5_01')!

describe('useModelHoldGeometry', () => {
  it('gives two holds of the same model and size one geometry, outline and surface', () => {
    const a = renderHook(() => useModelHoldGeometry(hold('a'), model))
    const b = renderHook(() => useModelHoldGeometry(hold('b'), model))

    expect(b.result.current).toBe(a.result.current)
    expect(b.result.current.outline()).toBe(a.result.current.outline())
    a.unmount()
    b.unmount()
  })

  it('gives a different size its own geometry', () => {
    const medium = renderHook(() => useModelHoldGeometry(hold('a', 1), model))
    const large = renderHook(() => useModelHoldGeometry(hold('b', 2), model))

    expect(large.result.current.geometry).not.toBe(medium.result.current.geometry)
    medium.unmount()
    large.unmount()
  })

  it('disposes the shared geometry when the last hold using it goes, not before', async () => {
    const a = renderHook(() => useModelHoldGeometry(hold('a'), model))
    const b = renderHook(() => useModelHoldGeometry(hold('b'), model))
    const dispose = vi.spyOn(a.result.current.geometry, 'dispose')

    a.unmount()
    await flush()
    expect(dispose).not.toHaveBeenCalled()

    b.unmount()
    await flush()
    expect(dispose).toHaveBeenCalledOnce()
  })
})

describe('useProceduralHoldGeometry', () => {
  it('keeps one shape per hold, since procedural shapes are randomised', () => {
    const volume = (id: string) => ({ ...hold(id), type: 'volume', variant: undefined }) as Hold

    const a = renderHook(() => useProceduralHoldGeometry(volume('a')))
    const b = renderHook(() => useProceduralHoldGeometry(volume('b')))

    expect(b.result.current.geometry).not.toBe(a.result.current.geometry)
    a.unmount()
    b.unmount()
  })
})
