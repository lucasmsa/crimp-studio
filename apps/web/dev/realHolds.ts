/* The app's own hold models on the dev pages' climbs, drawn and handed to the planner */
import * as THREE from 'three'
import type { Beta, GenHold, HoldShape } from '@crimp-studio/route-gen'
import { getModelVariant, getModelVariants, pickModelVariant } from '../src/pages/editor/components/WallCanvas3D/utils/holdModels'
import { holdModelGeometry, holdOnSurface, holdShapeOf } from '../src/pages/problems/utils/holdShapes'
import { createOutlineGeometry } from '../src/lib/three/outline'
import { getToonGradientMap } from '../src/lib/three/toon'
import { colors } from '../src/lib/colors'
import { holdsOf } from './climbs'

export interface RealHolds { group: THREE.Group; shapes: Record<string, HoldShape> }

const DEFAULT_SIZE = 10
const ink = new THREE.MeshBasicMaterial({ color: colors.problem.ink, side: THREE.BackSide }), paint = new THREE.MeshToonMaterial({ color: '#e08a2c', gradientMap: getToonGradientMap() })

/** `model` picks one model of each type by its place in the list; without it each hold gets one from its id */
export async function realHolds(beta: Beta, model?: number): Promise<RealHolds> {
  const group = new THREE.Group(), shapes: Record<string, HoldShape> = {}
  await Promise.all(holdsOf(beta).map(async (hold) => {
    const variants = getModelVariants(hold.type)
    const variant = model === undefined ? pickModelVariant(hold.id, hold.type) : variants[model % variants.length].variant
    const drawn = { type: hold.type, variant, size: DEFAULT_SIZE }, frame = frameOf(hold), shape = await holdShapeOf(drawn, frame)
    if (!shape) return
    shapes[hold.id] = shape
    const source = await holdModelGeometry(getModelVariant(hold.type, variant)!.path), geometry = source.clone().applyMatrix4(holdOnSurface(drawn)!)
    const mesh = new THREE.Group()
    mesh.add(new THREE.Mesh(geometry, paint), new THREE.Mesh(createOutlineGeometry(geometry, 0.004), ink))
    mesh.position.copy(frame.position)
    mesh.quaternion.copy(frame.quaternion)
    group.add(mesh)
  }))
  return { group, shapes }
}

function frameOf({ position, panelAngleDeg }: GenHold) {
  return { position: new THREE.Vector3(...position).multiplyScalar(0.01), quaternion: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(panelAngleDeg)) }
}
