import * as THREE from 'three'
import { HOLD_PROXY_LAYER } from '../constants/editor3d'

/** A hold drawn by its panel's batches keeps its mesh on this layer alone, so the camera skips it */
export const HOLD_PROXY_LAYERS = new THREE.Layers()
HOLD_PROXY_LAYERS.set(HOLD_PROXY_LAYER)

/* Never drawn: box selection only asks that a hold's material be visible and opaque */
export const HOLD_PROXY_MATERIAL = new THREE.MeshBasicMaterial()

/** Whether a mesh is a hold's stand-in, drawn by a batch rather than by itself */
export function isHoldProxy(mesh: THREE.Object3D): boolean {
  return mesh.layers.isEnabled(HOLD_PROXY_LAYER)
}
