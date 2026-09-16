import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { WallFace } from '@crimp-studio/wall-geometry'
import { HINGE } from '../config/hingeStyle'
import { bendArcPoints, bendArcTangent, hingeMarkerOf } from '../utils/hingeMarker'

const UP = new THREE.Vector3(0, 1, 0)

export function useHingeAxis(face: WallFace) {
  const marker = useMemo(() => hingeMarkerOf(face), [face])

  /* Separate tube radii keep the ink rim on the same curve as its core. */
  const arc = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(bendArcPoints(marker.arcX, marker.arcRadius))
    return {
      core: new THREE.TubeGeometry(curve, HINGE.arcSegments, HINGE.arcTube, 8, false),
      rim: new THREE.TubeGeometry(curve, HINGE.arcSegments, HINGE.arcTube + HINGE.inkThickness, 8, false),
    }
  }, [marker])

  useEffect(
    () => () => {
      arc.core.dispose()
      arc.rim.dispose()
    },
    [arc],
  )

  const head = useMemo(() => {
    const tangent = bendArcTangent()
    const tip = bendArcPoints(marker.arcX, marker.arcRadius).at(-1)!

    return {
      position: tip.clone().addScaledVector(tangent, HINGE.headLength / 2),
      quaternion: new THREE.Quaternion().setFromUnitVectors(UP, tangent),
    }
  }, [marker])

  return { marker, arc, head }
}
