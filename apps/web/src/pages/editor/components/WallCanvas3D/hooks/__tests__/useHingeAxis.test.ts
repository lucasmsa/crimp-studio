import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createRootFaceTree, rectOutline } from '@crimp-studio/wall-geometry'
import { colors } from '@/lib/colors'
import { HINGE } from '../../config/hingeStyle'
import { bendArcPoints, bendArcTangent, hingeMarkerOf } from '../../utils/hingeMarker'
import { useHingeAxis } from '../useHingeAxis'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('useHingeAxis', () => {
  it('preserves the marker, arc radii and arrow direction', () => {
    const faces = createRootFaceTree(300, 400, colors.wall.surface)
    const face = faces.byId[faces.rootId]
    const { result } = renderHook(() => useHingeAxis(face))
    const marker = hingeMarkerOf(face)
    const tangent = bendArcTangent()
    const tip = bendArcPoints(marker.arcX, marker.arcRadius).at(-1)!

    expect(result.current.marker).toEqual(marker)
    expect(result.current.arc.core.parameters.radius).toBe(HINGE.arcTube)
    expect(result.current.arc.rim.parameters.radius).toBe(HINGE.arcTube + HINGE.inkThickness)
    expect(result.current.arc.core.parameters.path).toBe(result.current.arc.rim.parameters.path)
    expect(result.current.head.position).toEqual(tip.addScaledVector(tangent, HINGE.headLength / 2))
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(result.current.head.quaternion).distanceTo(tangent)).toBeLessThan(1e-10)
  })

  it('keeps geometry for an unchanged face and disposes replaced geometry and geometry on unmount', () => {
    const faces = createRootFaceTree(300, 400, colors.wall.surface)
    const face = faces.byId[faces.rootId]
    const { result, rerender, unmount } = renderHook(({ currentFace }) => useHingeAxis(currentFace), {
      initialProps: { currentFace: face },
    })
    const firstArc = result.current.arc
    const disposeCore = vi.spyOn(firstArc.core, 'dispose')
    const disposeRim = vi.spyOn(firstArc.rim, 'dispose')

    rerender({ currentFace: face })

    expect(result.current.arc).toBe(firstArc)
    expect(disposeCore).not.toHaveBeenCalled()
    expect(disposeRim).not.toHaveBeenCalled()

    rerender({ currentFace: { ...face, outline: rectOutline(200, 300) } })

    expect(result.current.arc).not.toBe(firstArc)
    expect(disposeCore).toHaveBeenCalledOnce()
    expect(disposeRim).toHaveBeenCalledOnce()
    const disposeNextCore = vi.spyOn(result.current.arc.core, 'dispose')
    const disposeNextRim = vi.spyOn(result.current.arc.rim, 'dispose')

    unmount()

    expect(disposeNextCore).toHaveBeenCalledOnce()
    expect(disposeNextRim).toHaveBeenCalledOnce()
    expect(disposeCore).toHaveBeenCalledOnce()
    expect(disposeRim).toHaveBeenCalledOnce()
  })
})
