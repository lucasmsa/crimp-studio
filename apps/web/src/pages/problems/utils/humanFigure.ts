import * as THREE from 'three'
import { createOutlineGeometry } from '@/lib/three/outline'
import { getToonGradientMap } from '@/lib/three/toon'
import { colors } from '@/lib/colors'
import type { ClimberFigure } from './climberFigure'
import { humanBones, type RestBones } from './humanBones'
import { placeParts } from './placeParts'

const INK_M = 0.007
/** The face has its own ink, from a smoothed head: a line round every eyelid and nostril made it look odd */
const INKLESS = /^(head|eye|iris|pupil|lash|brow)/
/** Shading on a face stays gentle: at full strength it leaves blotches on the cheeks */
const FACE_STEPS = [205, 228, 255]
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

/** A human: its clothes and skin on the file's bones, and the mannequin's own shoes */
export function buildHumanFigure(human: THREE.Object3D, mannequin: THREE.Object3D): ClimberFigure {
  const root = new THREE.Group(), made: { dispose: () => void }[] = [], rest = restBonesOf(human), names = Object.keys(rest)
  const bones = names.map((name) => Object.assign(new THREE.Bone(), { name, matrixAutoUpdate: false }))
  const skeleton = new THREE.Skeleton(bones, names.map((name) => rest[name].matrix.clone().invert()))
  root.add(...bones)
  const keep = <T extends { dispose: () => void }>(thing: T): T => {
    made.push(thing)
    return thing
  }
  const toon = (source: THREE.MeshStandardMaterial, steps?: readonly number[]) => keep(new THREE.MeshToonMaterial({ color: source.color, gradientMap: getToonGradientMap(steps) }))
  const ink = keep(inkFor(INK_M)), thinInk = keep(inkFor(INK_M * 0.35)), shoeInk = keep(new THREE.MeshBasicMaterial({ color: colors.problem.ink, side: THREE.BackSide }))
  keep(skeleton)

  human.traverse((child) => {
    const source = child as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
    if (!source.isSkinnedMesh) return
    /* The file orders its bones its own way */
    const order = source.skeleton.bones.map((bone) => names.indexOf(bone.name)), geometry = keep(source.geometry.clone())
    const held = geometry.getAttribute('skinIndex'), moved = new Uint16Array(held.count * 4)
    for (let i = 0; i < held.count; i++) for (let k = 0; k < 4; k++) moved[i * 4 + k] = order[held.getComponent(i, k)]
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(moved, 4))
    const skin = toon(source.material, source.name.startsWith('head') ? FACE_STEPS : undefined)
    const layers = source.name.startsWith('head_ink') ? [ink] : INKLESS.test(source.name) ? [skin] : [skin, source.name.startsWith('hands') ? thinInk : ink]
    for (const material of layers) {
      const mesh = new THREE.SkinnedMesh(geometry, material)
      mesh.frustumCulled = false
      mesh.castShadow = material === skin
      mesh.raycast = () => {}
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
    shoe.add(new THREE.Mesh(source.geometry, toon(source.material)), new THREE.Mesh(keep(createOutlineGeometry(source.geometry, INK_M)), shoeInk))
    shoe.children.forEach((mesh) => { mesh.raycast = () => {} })
    shoe.children[0].castShadow = true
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
    dispose: () => made.forEach((thing) => thing.dispose()),
  }
}
