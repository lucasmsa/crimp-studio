import * as THREE from 'three'

/** What a slot draws: the hold itself, its ink hull, or a finish or chalk layer over it */
export type InstanceKind = 'body' | 'outline' | 'layer'

/** Everything that decides which draw call a slot lands in */
export interface BatchSpec {
  kind: InstanceKind
  geometry: THREE.BufferGeometry
  map: THREE.Texture | null
  transparent: boolean
  /**
   * Draw order among see-through batches. A hold's light chalk haze goes down
   * before its heavier grip chalk, as the per-hold meshes did
   */
  order: number
}

/** The per-hold part of a material, written into the instance attributes */
export interface InstanceLook {
  diffuse: THREE.Color
  emissive: THREE.Color
  emissiveIntensity: number
  opacity: number
}

export interface SlotRequest {
  spec: BatchSpec
  look: InstanceLook
}

export type MaterialFactory = (spec: BatchSpec) => THREE.Material

const MIN_CAPACITY = 4

export function batchKey(spec: BatchSpec): string {
  return [spec.kind, spec.geometry.uuid, spec.map?.uuid ?? '-', spec.transparent ? 't' : 'o', spec.order].join(':')
}

interface Member {
  holder: Holder
  look: InstanceLook
  index: number
  lookDirty: boolean
}

interface Holder {
  object: THREE.Object3D
  matrix: THREE.Matrix4
  /* False until the first measure, so a new hold always writes its matrix */
  written: boolean
  members: Map<string, { batch: Batch; member: Member }>
}

/**
 * One draw call: every slot that shares a spec. The geometry is a thin copy of
 * the shared one that points at the same vertex buffers, so the GPU holds the
 * vertices once, plus this batch's own per-instance colour attributes.
 */
class Batch {
  readonly mesh: THREE.InstancedMesh
  private readonly members: Member[] = []
  /* Colour and opacity in one vec4, emissive in a vec3: two buffers per batch */
  private readonly diffuse: THREE.InstancedBufferAttribute
  private readonly emissive: THREE.InstancedBufferAttribute
  private matrixDirty = false
  private lookDirty = false

  readonly spec: BatchSpec
  readonly capacity: number

  constructor(spec: BatchSpec, material: THREE.Material, capacity: number) {
    this.spec = spec
    this.capacity = capacity
    const geometry = shareVertices(spec.geometry)
    this.diffuse = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    this.emissive = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    for (const attribute of [this.diffuse, this.emissive]) attribute.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('instanceDiffuse', this.diffuse)
    geometry.setAttribute('instanceEmissive', this.emissive)

    this.mesh = new THREE.InstancedMesh(geometry, material, capacity)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.count = 0
    /* Culled per hold the way single meshes were would need a sphere per
       instance; a batch that is partly off screen draws the rest anyway */
    this.mesh.frustumCulled = false
    this.mesh.castShadow = spec.kind === 'body'
    this.mesh.receiveShadow = spec.kind !== 'outline'
    this.mesh.renderOrder = spec.order
    this.mesh.raycast = () => {}
  }

  get size() {
    return this.members.length
  }

  add(holder: Holder, look: InstanceLook): Member {
    const member: Member = { holder, look, index: this.members.length, lookDirty: true }
    this.members.push(member)
    this.mesh.count = this.members.length
    this.writeMatrix(member)
    return member
  }

  remove(member: Member) {
    const last = this.members.pop()!
    if (last !== member) {
      last.index = member.index
      this.members[member.index] = last
      last.lookDirty = true
      this.writeMatrix(last)
    }
    this.mesh.count = this.members.length
  }

  /** Every member, in slot order, for moving into a larger batch */
  takeAll(): Member[] {
    return [...this.members]
  }

  writeMatrix(member: Member) {
    this.mesh.instanceMatrix.array.set(member.holder.matrix.elements, member.index * 16)
    this.matrixDirty = true
  }

  writeLook(member: Member) {
    const { look, index } = member
    this.diffuse.setXYZW(index, look.diffuse.r, look.diffuse.g, look.diffuse.b, look.opacity)
    /* Premultiplied the way three uploads a material's emissive uniform */
    const emissive = scaledEmissive.copy(look.emissive).multiplyScalar(look.emissiveIntensity)
    this.emissive.setXYZ(index, emissive.r, emissive.g, emissive.b)
    member.lookDirty = false
    this.lookDirty = true
  }

  flush(): boolean {
    for (const member of this.members) if (member.lookDirty) this.writeLook(member)
    const wrote = this.matrixDirty || this.lookDirty
    if (this.matrixDirty) this.mesh.instanceMatrix.needsUpdate = true
    if (this.lookDirty) {
      this.diffuse.needsUpdate = true
      this.emissive.needsUpdate = true
    }
    this.matrixDirty = false
    this.lookDirty = false
    return wrote
  }

  dispose() {
    this.mesh.removeFromParent()
    disposeSharedCopy(this.mesh.geometry)
    this.mesh.dispose()
  }
}

const scaledEmissive = new THREE.Color()

/** A geometry that draws the source's vertex buffers, so it can carry its own instance attributes */
function shareVertices(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute)
  geometry.setIndex(source.index)
  if (!source.boundingSphere) source.computeBoundingSphere()
  if (!source.boundingBox) source.computeBoundingBox()
  geometry.boundingSphere = source.boundingSphere
  geometry.boundingBox = source.boundingBox
  geometry.userData.sharedAttributes = Object.keys(source.attributes)
  return geometry
}

/* Disposing a geometry frees every attribute it holds on the GPU. The shared
   vertex buffers belong to the source, which other holds may still draw, so
   they are taken off this copy first */
function disposeSharedCopy(geometry: THREE.BufferGeometry) {
  for (const name of geometry.userData.sharedAttributes as string[]) geometry.deleteAttribute(name)
  geometry.setIndex(null)
  geometry.dispose()
}

const relative = new THREE.Matrix4()

/**
 * Draws holds as instanced batches under `root`, one draw call per model,
 * size and finish instead of several per hold. Each hold keeps its own object
 * in the scene, a stand-in that springs, picks and measures as before; the
 * batches copy its transform relative to `root`'s parent on every sync.
 */
export class HoldInstanceBatches {
  private readonly batches = new Map<string, Batch>()
  private readonly holders = new Set<Holder>()

  private readonly root: THREE.Object3D
  private readonly createMaterial: MaterialFactory

  constructor(root: THREE.Object3D, createMaterial: MaterialFactory) {
    this.root = root
    this.createMaterial = createMaterial
  }

  /** Starts drawing a hold through its stand-in object; returns how to update and stop it */
  attach(object: THREE.Object3D) {
    const holder: Holder = { object, matrix: new THREE.Matrix4(), written: false, members: new Map() }
    this.holders.add(holder)
    this.measure(holder)

    return {
      setSlots: (requests: SlotRequest[]) => this.setSlots(holder, requests),
      detach: () => {
        for (const { batch, member } of holder.members.values()) this.leave(batch, member)
        holder.members.clear()
        this.holders.delete(holder)
      },
    }
  }

  /** Copies every moved transform and changed look into the batches; true when anything was written */
  sync(): boolean {
    for (const holder of this.holders) {
      if (!this.measure(holder)) continue
      for (const { batch, member } of holder.members.values()) batch.writeMatrix(member)
    }
    let wrote = false
    for (const batch of this.batches.values()) wrote = batch.flush() || wrote
    return wrote
  }

  /** Draw calls this root adds per pass */
  get batchCount() {
    return this.batches.size
  }

  dispose() {
    for (const batch of this.batches.values()) batch.dispose()
    this.batches.clear()
    this.holders.clear()
  }

  /** True when anything drawn changed */
  private setSlots(holder: Holder, requests: SlotRequest[]): boolean {
    const wanted = new Map(requests.map((request) => [batchKey(request.spec), request]))
    let changed = false

    for (const [key, { batch, member }] of holder.members) {
      if (wanted.has(key)) continue
      this.leave(batch, member)
      holder.members.delete(key)
      changed = true
    }

    for (const [key, request] of wanted) {
      const current = holder.members.get(key)
      if (current) {
        if (!sameLook(current.member.look, request.look)) {
          current.member.look = request.look
          current.member.lookDirty = true
          changed = true
        }
        continue
      }
      const batch = this.batchFor(key, request.spec)
      holder.members.set(key, { batch, member: batch.add(holder, request.look) })
      changed = true
    }
    return changed
  }

  private batchFor(key: string, spec: BatchSpec): Batch {
    const existing = this.batches.get(key)
    if (existing && existing.size < existing.capacity) return existing

    const capacity = existing ? existing.capacity * 2 : MIN_CAPACITY
    const batch = new Batch(spec, existing?.mesh.material as THREE.Material ?? this.createMaterial(spec), capacity)
    this.root.add(batch.mesh)
    this.batches.set(key, batch)
    if (existing) this.regrow(key, existing, batch)
    return batch
  }

  /* A batch is sized when it is made; outgrowing it moves every member into a
     new one twice the size, keeping the material */
  private regrow(key: string, from: Batch, to: Batch) {
    for (const member of from.takeAll()) {
      const moved = to.add(member.holder, member.look)
      member.holder.members.set(key, { batch: to, member: moved })
    }
    from.dispose()
  }

  private leave(batch: Batch, member: Member) {
    batch.remove(member)
    if (batch.size > 0) return
    const key = batchKey(batch.spec)
    if (this.batches.get(key) === batch) this.batches.delete(key)
    ;(batch.mesh.material as THREE.Material).dispose()
    batch.dispose()
  }

  /** The stand-in's transform relative to the root's parent; true when it moved since the last sync */
  private measure(holder: Holder): boolean {
    const stop = this.root.parent
    holder.object.updateMatrix()
    relative.copy(holder.object.matrix)
    for (let object = holder.object.parent; object && object !== stop; object = object.parent) {
      object.updateMatrix()
      relative.premultiply(object.matrix)
    }
    if (holder.written && relative.equals(holder.matrix)) return false
    holder.matrix.copy(relative)
    holder.written = true
    return true
  }
}

function sameLook(a: InstanceLook, b: InstanceLook): boolean {
  return a.diffuse.equals(b.diffuse) && a.emissive.equals(b.emissive) &&
    a.emissiveIntensity === b.emissiveIntensity && a.opacity === b.opacity
}
