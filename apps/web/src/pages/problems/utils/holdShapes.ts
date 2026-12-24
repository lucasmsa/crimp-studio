import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { HoldShape } from '@crimp-studio/route-gen'
import { CM_TO_M, HOLD_EMBED_DEPTH, type SurfaceFrame } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { getModelScaleFactor, getModelVariant } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'

type Shaped = Pick<Hold, 'type' | 'variant' | 'size' | 'rotation'>

const models = new Map<string, Promise<THREE.BufferGeometry>>()

/** A hold model's mesh, fetched once */
export function holdModelGeometry(path: string): Promise<THREE.BufferGeometry> {
  const known = models.get(path)
  if (known) return known
  const loading = new GLTFLoader().loadAsync(path).then(({ scene }) => {
    let found: THREE.BufferGeometry | undefined
    scene.traverse((child) => { found ??= (child as THREE.Mesh).isMesh ? (child as THREE.Mesh).geometry : undefined })
    if (!found) throw new Error(`No mesh geometry found in ${path}`)
    return found
  })
  models.set(path, loading)
  loading.catch(() => models.delete(path))
  return loading
}

/** How a hold's model sits on its surface, in metres: scaled and turned as HoldMesh draws it */
export function holdOnSurface(hold: Shaped): THREE.Matrix4 | null {
  const model = getModelVariant(hold.type, hold.variant)
  if (!model) return null
  const scale = getModelScaleFactor(model, hold.type, hold.size)
  return new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(hold.rotation ?? 0)).scale(new THREE.Vector3().setScalar(scale)).setPosition(0, 0, -HOLD_EMBED_DEPTH)
}

/** The surface of a hold as the climber's hands and feet meet it. Null for a hold drawn without a model, whose shape is made up on the spot. */
export async function holdShapeOf(hold: Shaped, { position, quaternion }: SurfaceFrame): Promise<HoldShape | null> {
  const model = getModelVariant(hold.type, hold.variant), placed = holdOnSurface(hold)
  if (!model || !placed) return null
  const geometry = await holdModelGeometry(model.path), source = geometry.getAttribute('position'), corners = new Float32Array(source.count * 3), corner = new THREE.Vector3()
  for (let i = 0; i < source.count; i++) corner.fromBufferAttribute(source, i).applyMatrix4(placed).divideScalar(CM_TO_M).toArray(corners, i * 3)
  const axis = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(quaternion).toArray()
  return {
    frame: { at: position.clone().divideScalar(CM_TO_M).toArray(), right: axis(1, 0, 0), up: axis(0, 1, 0), out: axis(0, 0, 1) },
    corners,
    triangles: geometry.index ? Uint32Array.from(geometry.index.array) : Uint32Array.from({ length: source.count }, (_, i) => i),
  }
}
