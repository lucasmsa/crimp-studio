import { useEffect } from 'react'
import type * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import type { Hold } from '@/stores/wallStore'
import type { HoldModelVariant } from '../config/holdModelConfig.generated'
import { createHoldGeometry } from '../utils/holdGeometry'
import { getModelScaleFactor, proceduralHoldScale } from '../utils/holdModels'
import { createHoldGeometrySet, holdGeometries, type HoldGeometrySet } from '../utils/holdGeometrySet'

/**
 * The shared geometry set under `key`, held for as long as the hold is
 * mounted. `build` only runs when no hold has that key yet.
 */
function useSharedHoldGeometry(key: string, build: () => THREE.BufferGeometry): HoldGeometrySet {
  const set = holdGeometries.get(key, () => createHoldGeometrySet(build()))

  useEffect(() => {
    holdGeometries.retain(key, set)
    return () => holdGeometries.release(key)
  }, [key, set])

  return set
}

/**
 * Procedural shapes are randomised as they are built, so each hold keeps its
 * own: the key carries the hold id
 */
export function useProceduralHoldGeometry(hold: Hold): HoldGeometrySet {
  const holdScale = proceduralHoldScale(hold.type, hold.size)

  return useSharedHoldGeometry(`procedural:${hold.id}:${hold.type}:${holdScale}`, () => createHoldGeometry(hold.type, holdScale))
}

function findMeshGeometry(scene: THREE.Group): THREE.BufferGeometry | null {
  let geometry: THREE.BufferGeometry | null = null
  scene.traverse((child) => {
    if (!geometry && (child as THREE.Mesh).isMesh) {
      geometry = (child as THREE.Mesh).geometry
    }
  })
  return geometry
}

/**
 * Loads a hold's GLB model (suspends while fetching) and returns its geometry
 * scaled to the hold's target on-wall footprint. Scale is baked into the
 * geometry so downstream measurement (collision box, hit area) needs no
 * knowledge of the model. Every hold of the same model and size draws the same
 * geometry, outline and surface.
 */
export function useModelHoldGeometry(hold: Hold, model: HoldModelVariant): HoldGeometrySet {
  const { scene } = useGLTF(model.path)
  const scaleFactor = getModelScaleFactor(model, hold.type, hold.size)

  return useSharedHoldGeometry(`model:${model.path}:${scaleFactor}`, () => {
    const source = findMeshGeometry(scene)
    if (!source) {
      throw new Error(`No mesh geometry found in ${model.path}`)
    }
    const geometry = source.clone()
    geometry.scale(scaleFactor, scaleFactor, scaleFactor)
    return geometry
  })
}
