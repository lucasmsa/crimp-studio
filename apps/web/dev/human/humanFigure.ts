import * as THREE from 'three'
import type { Climber, Frame } from '@crimp-studio/route-gen'
import { createOutlineGeometry } from '../../src/lib/three/outline'
import { getToonGradientMap } from '../../src/lib/three/toon'
import { colors } from '../../src/lib/colors'
import { placeParts } from '../../src/pages/problems/utils/placeParts'
import { humanBones, type RestBones } from './humanBones'

export type Look = 'a' | 'b' | 'c'
export interface HumanFigure { root: THREE.Group; pose: (frame: Frame, climber: Climber) => void }

const INK_M = 0.007
const SHOE = /^(foot|sole)_[LR]$/

/** Clothes and skin wear the file's colours in the app's cel shading, with the same ink line as the mannequin */
function inkFor(thickness: number): THREE.MeshBasicMaterial {
  const ink = new THREE.MeshBasicMaterial({ color: colors.problem.ink, side: THREE.BackSide })
  ink.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normal * ${thickness.toFixed(4)};`)
  }
  ink.customProgramCacheKey = () => `ink${thickness}`
  return ink
}

export function restBonesOf(human: THREE.Object3D): RestBones {
  const rest: RestBones = {}
  human.updateMatrixWorld(true)
  human.traverse((bone) => {
    if ((bone as THREE.Bone).isBone && typeof bone.userData.length === 'number') rest[bone.name] = { matrix: bone.matrixWorld.clone(), length: bone.userData.length }
  })
  return rest
}

/** One look of a human: its clothes and skin on the file's bones, and the mannequin's own shoes */
export function buildHumanFigure(human: THREE.Object3D, mannequin: THREE.Object3D, look: Look): HumanFigure {
  const root = new THREE.Group(), rest = restBonesOf(human), names = Object.keys(rest)
  const bones = names.map((name) => Object.assign(new THREE.Bone(), { name, matrixAutoUpdate: false }))
  const skeleton = new THREE.Skeleton(bones, names.map((name) => rest[name].matrix.clone().invert()))
  root.add(...bones)
  const toon = (source: THREE.MeshStandardMaterial) => new THREE.MeshToonMaterial({ color: source.color, gradientMap: getToonGradientMap() })
  const ink = inkFor(INK_M), thinInk = inkFor(INK_M * 0.35)

  human.traverse((child) => {
    const source = child as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
    if (!source.isSkinnedMesh) return
    const piece = source.name
    const [wearers] = piece.split('_')
    if (wearers !== 'all' && !wearers.includes(look)) return
    /* The file orders its bones its own way */
    const order = source.skeleton.bones.map((bone) => names.indexOf(bone.name)), geometry = source.geometry.clone()
    const held = geometry.getAttribute('skinIndex'), moved = new Uint16Array(held.count * 4)
    for (let i = 0; i < held.count; i++) for (let k = 0; k < 4; k++) moved[i * 4 + k] = order[held.getComponent(i, k)]
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(moved, 4))
    const fine = /hands|arms|eye|brow|iris/.test(piece)
    for (const material of /iris|brow|eye/.test(piece) || source.material.name === 'lips' ? [toon(source.material)] : [toon(source.material), fine ? thinInk : ink]) {
      const mesh = new THREE.SkinnedMesh(geometry, material)
      mesh.frustumCulled = false
      mesh.bind(skeleton, new THREE.Matrix4())
      root.add(mesh)
    }
  })

  const shoes = new Map<string, THREE.Group>()
  mannequin.traverse((child) => {
    const source = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
    if (!source.isMesh || !SHOE.test(source.name)) return
    const shoe = new THREE.Group()
    shoe.matrixAutoUpdate = false
    shoe.add(new THREE.Mesh(source.geometry, toon(source.material)), new THREE.Mesh(createOutlineGeometry(source.geometry, INK_M), new THREE.MeshBasicMaterial({ color: colors.problem.ink, side: THREE.BackSide })))
    shoes.set(source.name, shoe)
    root.add(shoe)
  })

  return {
    root,
    pose: (frame, climber) => {
      const placed = humanBones(frame, climber, rest), parts = placeParts(frame, climber)
      bones.forEach((bone) => bone.matrix.copy(placed[bone.name]))
      shoes.forEach((shoe, name) => shoe.matrix.copy(parts[name]))
      root.updateMatrixWorld(true)
    },
  }
}
