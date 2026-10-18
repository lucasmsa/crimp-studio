import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { HoldInstanceBatches, type BatchSpec, type InstanceLook } from '../holdInstanceBatches'

function scene() {
  const panel = new THREE.Group()
  const root = new THREE.Group()
  panel.add(root)
  const created: THREE.Material[] = []
  const batches = new HoldInstanceBatches(root, () => {
    const material = new THREE.MeshBasicMaterial()
    created.push(material)
    return material
  })
  return { panel, root, batches, created }
}

/** A hold as HoldMesh builds it: a sprung group with the stand-in mesh under it */
function standIn(panel: THREE.Group, x: number, y: number, turn = 0, scale = 1) {
  const group = new THREE.Group()
  group.position.set(x, y, 0.01)
  const mesh = new THREE.Mesh(new THREE.BufferGeometry())
  mesh.rotation.z = turn
  mesh.scale.setScalar(scale)
  group.add(mesh)
  panel.add(group)
  return mesh
}

const shape = new THREE.BoxGeometry(0.1, 0.1, 0.05)
const body: BatchSpec = { kind: 'body', geometry: shape, map: null, transparent: false, order: 0 }

function look(color = '#25E712', emissive = '#ffffff', emissiveIntensity = 0, opacity = 1): InstanceLook {
  return { diffuse: new THREE.Color(color), emissive: new THREE.Color(emissive), emissiveIntensity, opacity }
}

function instancedMeshes(root: THREE.Group) {
  return root.children.filter((child): child is THREE.InstancedMesh => (child as THREE.InstancedMesh).isInstancedMesh)
}

function matrixAt(mesh: THREE.InstancedMesh, index: number) {
  const matrix = new THREE.Matrix4()
  mesh.getMatrixAt(index, matrix)
  return matrix
}

describe('HoldInstanceBatches', () => {
  it('draws holds of one model, size and finish in one batch', () => {
    const { panel, root, batches } = scene()

    batches.attach(standIn(panel, 0.1, 0.2)).setSlots([{ spec: body, look: look() }])
    batches.attach(standIn(panel, 0.5, 0.2)).setSlots([{ spec: body, look: look('#C1121C') }])
    batches.sync()

    expect(batches.batchCount).toBe(1)
    expect(instancedMeshes(root)).toHaveLength(1)
    expect(instancedMeshes(root)[0].count).toBe(2)
  })

  it('gives a different geometry, texture or see-through layer its own batch', () => {
    const { panel, batches } = scene()
    const map = new THREE.Texture()

    batches.attach(standIn(panel, 0, 0)).setSlots([
      { spec: body, look: look() },
      { spec: { ...body, map }, look: look() },
      { spec: { ...body, kind: 'layer', transparent: true, order: 1 }, look: look() },
      { spec: { ...body, geometry: new THREE.BoxGeometry(0.2, 0.2, 0.05) }, look: look() },
    ])

    expect(batches.batchCount).toBe(4)
  })

  it('writes each stand-in transform relative to the panel, springs included', () => {
    const { panel, root, batches } = scene()
    panel.position.set(3, 1, 0)
    panel.rotation.x = 0.4
    const mesh = standIn(panel, 0.4, 0.7, 0.3, 1.06)

    batches.attach(mesh).setSlots([{ spec: body, look: look() }])
    batches.sync()

    panel.updateMatrixWorld(true)
    const expected = panel.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
    expect(matrixAt(instancedMeshes(root)[0], 0).toArray().map((n) => +n.toFixed(5)))
      .toEqual(expected.toArray().map((n) => +n.toFixed(5)))
  })

  it('writes only when a stand-in moved or a look changed', () => {
    const { panel, batches } = scene()
    const mesh = standIn(panel, 0.1, 0.1)
    const hold = batches.attach(mesh)
    hold.setSlots([{ spec: body, look: look() }])
    expect(batches.sync()).toBe(true)

    expect(batches.sync()).toBe(false)
    expect(hold.setSlots([{ spec: body, look: look() }])).toBe(false)

    mesh.rotation.z = 1
    expect(batches.sync()).toBe(true)
    expect(hold.setSlots([{ spec: body, look: look('#ffffff', '#EF4444', 1.2) }])).toBe(true)
    expect(batches.sync()).toBe(true)
  })

  it('carries colour, emissive premultiplied by its intensity, and opacity per instance', () => {
    const { panel, root, batches } = scene()
    batches.attach(standIn(panel, 0, 0)).setSlots([{ spec: body, look: look('#25E712', '#EF4444', 1.2, 0.3) }])
    batches.sync()

    const geometry = instancedMeshes(root)[0].geometry
    const red = new THREE.Color('#EF4444').multiplyScalar(1.2)
    const green = new THREE.Color('#25E712')
    expect(Array.from(geometry.getAttribute('instanceDiffuse').array.slice(0, 4))).toEqual([green.r, green.g, green.b, 0.3].map(Math.fround))
    expect(Array.from(geometry.getAttribute('instanceEmissive').array.slice(0, 3))).toEqual([red.r, red.g, red.b].map(Math.fround))
  })

  it('moves the last hold into the gap when one leaves, keeping its transform and look', () => {
    const { panel, root, batches } = scene()
    const first = batches.attach(standIn(panel, 0.1, 0))
    first.setSlots([{ spec: body, look: look('#C1121C') }])
    const lastMesh = standIn(panel, 0.9, 0)
    batches.attach(lastMesh).setSlots([{ spec: body, look: look('#2874B2') }])
    batches.sync()

    first.detach()
    batches.sync()

    const mesh = instancedMeshes(root)[0]
    const blue = new THREE.Color('#2874B2')
    expect(mesh.count).toBe(1)
    expect(new THREE.Vector3().setFromMatrixPosition(matrixAt(mesh, 0)).x).toBeCloseTo(0.9)
    expect(mesh.geometry.getAttribute('instanceDiffuse').getX(0)).toBe(Math.fround(blue.r))
  })

  it('drops a batch and its material when its last hold leaves, without freeing the shared vertices', () => {
    const { panel, root, batches, created } = scene()
    const sourceDisposed = vi.fn()
    shape.addEventListener('dispose', sourceDisposed)
    const hold = batches.attach(standIn(panel, 0, 0))
    hold.setSlots([{ spec: body, look: look() }])
    const materialDisposed = vi.fn()
    created[0].addEventListener('dispose', materialDisposed)

    hold.detach()

    expect(batches.batchCount).toBe(0)
    expect(instancedMeshes(root)).toHaveLength(0)
    expect(materialDisposed).toHaveBeenCalled()
    expect(sourceDisposed).not.toHaveBeenCalled()
    expect(shape.getAttribute('position')).toBeDefined()
    shape.removeEventListener('dispose', sourceDisposed)
  })

  it('outgrows its first size without losing a hold or making a second material', () => {
    const { panel, root, batches, created } = scene()
    for (let index = 0; index < 9; index++) {
      batches.attach(standIn(panel, index / 10, 0)).setSlots([{ spec: body, look: look() }])
    }
    batches.sync()

    const meshes = instancedMeshes(root)
    expect(meshes).toHaveLength(1)
    expect(meshes[0].count).toBe(9)
    expect(created).toHaveLength(1)
    const xs = Array.from({ length: 9 }, (_, index) => new THREE.Vector3().setFromMatrixPosition(matrixAt(meshes[0], index)).x)
    expect(xs.map((x) => +x.toFixed(3)).sort()).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8])
  })

  it('moves a hold between batches when its finish changes', () => {
    const { panel, batches } = scene()
    const hold = batches.attach(standIn(panel, 0, 0))
    hold.setSlots([{ spec: body, look: look() }])

    hold.setSlots([{ spec: { ...body, map: new THREE.Texture() }, look: look() }])

    expect(batches.batchCount).toBe(1)
  })

  it('casts shadows from bodies only, and draws see-through layers in their order', () => {
    const { panel, root, batches } = scene()
    batches.attach(standIn(panel, 0, 0)).setSlots([
      { spec: body, look: look() },
      { spec: { ...body, kind: 'outline' }, look: look() },
      { spec: { ...body, kind: 'layer', transparent: true, order: 1 }, look: look() },
    ])

    const byKind = new Map(instancedMeshes(root).map((mesh) => [mesh.renderOrder === 1 ? 'layer' : mesh.castShadow ? 'body' : 'outline', mesh]))
    expect(byKind.get('body')!.receiveShadow).toBe(true)
    expect(byKind.get('outline')!.receiveShadow).toBe(false)
    expect(byKind.get('layer')!.castShadow).toBe(false)
    expect(byKind.get('layer')!.receiveShadow).toBe(true)
  })
})
