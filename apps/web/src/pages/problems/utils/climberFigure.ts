import * as THREE from 'three'
import type { Climber, Frame } from '@crimp-studio/route-gen'
import { createOutlineGeometry } from '@/lib/three/outline'
import { getToonGradientMap } from '@/lib/three/toon'
import { colors } from '@/lib/colors'
import { CLIMBER_FIGURE } from '../config/climberConfig'
import { placeParts } from './placeParts'

export interface ClimberFigure {
  root: THREE.Group
  pose: (frame: Frame, climber: Climber) => void
  dispose: () => void
}

/** The mannequin, built from the parts of climber.glb. Colours and see-through come from the file, so a retouch there shows here. */
export function buildClimberFigure(scene: THREE.Object3D): ClimberFigure {
  const { order, outlineCm, fingerOutlineCm } = CLIMBER_FIGURE
  const root = new THREE.Group()
  const parts = new Map<string, THREE.Group>()
  const made: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(thing: T): T => {
    made.push(thing)
    return thing
  }

  /* Depth first, colour second: overlapping see-through parts then blend with the wall once, not with each other */
  const depthOnly = keep(new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }))
  const ink = keep(new THREE.MeshBasicMaterial({ color: colors.problem.ink, side: THREE.BackSide, transparent: true, depthWrite: false }))
  const tints = new Map<string, THREE.MeshToonMaterial>()
  const tintOf = (source: THREE.MeshStandardMaterial) => {
    const known = tints.get(source.name)
    if (known) return known
    const tint = keep(new THREE.MeshToonMaterial({ color: source.color, opacity: source.opacity, gradientMap: getToonGradientMap(), transparent: true, depthWrite: false }))
    tints.set(source.name, tint)
    return tint
  }

  scene.traverse((child) => {
    const source = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
    if (!source.isMesh) return
    const part = new THREE.Group()
    part.matrixAutoUpdate = false
    const layer = (geometry: THREE.BufferGeometry, material: THREE.Material, renderOrder: number) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.renderOrder = renderOrder
      mesh.raycast = () => {}
      part.add(mesh)
      return mesh
    }
    const first = source.material.opacity < 1 ? order.seeThrough : order.solid
    layer(source.geometry, depthOnly, first).castShadow = true
    layer(source.geometry, tintOf(source.material), first + 1)
    layer(keep(createOutlineGeometry(source.geometry, (/^(finger|thumb)/.test(source.name) ? fingerOutlineCm : outlineCm) / 100)), ink, first + 2)
    parts.set(source.name, part)
    root.add(part)
  })

  return {
    root,
    pose: (frame, climber) => {
      for (const [name, matrix] of Object.entries(placeParts(frame, climber))) parts.get(name)?.matrix.copy(matrix)
      root.updateMatrixWorld(true)
    },
    dispose: () => made.forEach((thing) => thing.dispose()),
  }
}
