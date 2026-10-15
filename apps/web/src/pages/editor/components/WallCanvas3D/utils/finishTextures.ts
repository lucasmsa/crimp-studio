import * as THREE from 'three'
import { hashHoldId } from './holdModels'
import { FINISH_TILE_M } from './holdSurface'

export type FinishTextureKind = 'grit' | 'wood' | 'chalk'

/** Textures drawn per kind. Holds share them by id, so memory stops here however many holds there are */
export const FINISH_POOL_SIZE = 3

const TEXTURE_PX = 256

/**
 * How much hold surface one drawing of grit or wood covers, in metres. Grit has
 * to stay fine enough to read as texture rather than spots
 */
const TILE_M: Record<Exclude<FinishTextureKind, 'chalk'>, number> = { grit: FINISH_TILE_M, wood: 0.2 }

/**
 * Chalk tile sizes, about 1.4x apart. A hold's chalk tile is the smallest one
 * its footprint fits in, so every hold carries the whole cloud field once: a
 * fixed tile left a 15cm jug showing a corner of it, often between clouds,
 * and repeated in polka dots across a volume
 */
export const CHALK_TILES_M = [0.08, 0.11, 0.16, 0.22, 0.32, 0.45, 0.64, 0.9, 1.25] as const

export function chalkTileFor(footprintM: number): number {
  return CHALK_TILES_M.find((tile) => tile >= footprintM) ?? CHALK_TILES_M[CHALK_TILES_M.length - 1]
}

/**
 * A fixed pool of textures per kind, handed out by hold id so neighbours
 * rarely match while the pool never grows with the wall. The factory is a
 * parameter so the bound can be tested without a canvas.
 */
export function createTexturePool<T>(draw: (kind: FinishTextureKind, seed: number) => T) {
  const drawn = new Map<string, T>()
  return {
    get(kind: FinishTextureKind, holdId: string): T {
      const seed = hashHoldId(holdId) % FINISH_POOL_SIZE
      const key = `${kind}:${seed}`
      let texture = drawn.get(key)
      if (texture === undefined) {
        texture = draw(kind, seed)
        drawn.set(key, texture)
      }
      return texture
    },
    size: () => drawn.size,
  }
}

const pool = createTexturePool(drawFinishTexture)
const chalkByTile = new Map<string, THREE.CanvasTexture>()

export function getFinishTexture(kind: Exclude<FinishTextureKind, 'chalk'>, holdId: string): THREE.CanvasTexture {
  return pool.get(kind, holdId)
}

/**
 * Chalk sized to the hold. Each tile size is a clone of a pooled drawing: it
 * shares the drawing's image, so the GPU uploads it once, and only the repeat
 * differs. Bounded at pool size times tile sizes however many holds there are
 */
export function getChalkTexture(holdId: string, footprintM: number): THREE.CanvasTexture {
  const drawing = pool.get('chalk', holdId)
  const tile = chalkTileFor(footprintM)
  const key = `${drawing.uuid}:${tile}`
  let texture = chalkByTile.get(key)
  if (texture === undefined) {
    texture = drawing.clone()
    texture.repeat.setScalar(FINISH_TILE_M / tile)
    chalkByTile.set(key, texture)
  }
  return texture
}

/* Grit and wood are drawn on white, since the material colour multiplies the
   texture: the hold keeps its colour and the texture only darkens it. Chalk is
   drawn on transparent, as a layer over whatever finish is under it */
function drawFinishTexture(kind: FinishTextureKind, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = TEXTURE_PX
  canvas.height = TEXTURE_PX
  const ctx = canvas.getContext('2d')!
  const random = seededRandom(seed * 7919 + kind.length)
  DRAW[kind](ctx, random)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  /* Surface UVs count FINISH_TILE_M per unit; this stretches a drawing to its own
     tile. Chalk's tile depends on the hold, so getChalkTexture sets it */
  if (kind !== 'chalk') texture.repeat.setScalar(FINISH_TILE_M / TILE_M[kind])
  texture.anisotropy = 4
  return texture
}

type Draw = (ctx: CanvasRenderingContext2D, random: () => number) => void

/* Grip texture is a few millimetres across on a real hold, which the toon
   bands and a 4m framing flatten to nothing. Drawn coarser than life, so the
   grip side reads as rougher and darker than the rest at working distance */
const drawGrit: Draw = (ctx, random) => {
  ctx.fillStyle = '#C8C8C8'
  ctx.fillRect(0, 0, TEXTURE_PX, TEXTURE_PX)
  for (let i = 0; i < 900; i += 1) {
    const shade = Math.round(120 + random() * 135)
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`
    wrappedDisc(ctx, random() * TEXTURE_PX, random() * TEXTURE_PX, 1.5 + random() * 3)
  }
}

/* Grain runs along the tile's v, each line wandering a little; early and late
   wood alternate as lighter and darker bands */
const drawWood: Draw = (ctx, random) => {
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, TEXTURE_PX, TEXTURE_PX)
  const lines = 14
  for (let line = 0; line < lines; line += 1) {
    const x0 = (line / lines) * TEXTURE_PX + random() * 6
    const shade = Math.round(150 + random() * 60)
    ctx.strokeStyle = `rgba(${shade - 30}, ${shade - 45}, ${shade - 60}, 0.55)`
    ctx.lineWidth = 2 + random() * 5
    const phase = random() * Math.PI * 2
    ctx.beginPath()
    for (let y = -4; y <= TEXTURE_PX + 4; y += 8) {
      /* A whole number of waves per tile, so the grain meets itself at the seam */
      const x = x0 + Math.sin((y / TEXTURE_PX) * Math.PI * 2 * 2 + phase) * 4
      if (y < 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}

/* White chalk in soft clouds, and a few dark rubber smears from shoes. Dense
   enough that a 15cm jug, about 24px at the default framing, reads as chalked */
const drawChalk: Draw = (ctx, random) => {
  ctx.clearRect(0, 0, TEXTURE_PX, TEXTURE_PX)
  for (let i = 0; i < 24; i += 1) {
    const x = random() * TEXTURE_PX
    const y = random() * TEXTURE_PX
    const r = 10 + random() * 26
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, r)
    cloud.addColorStop(0, `rgba(255, 255, 255, ${0.4 + random() * 0.3})`)
    cloud.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = cloud
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.strokeStyle = 'rgba(20, 20, 20, 0.45)'
  ctx.lineCap = 'round'
  for (let i = 0; i < 2; i += 1) {
    const x = random() * TEXTURE_PX
    const y = random() * TEXTURE_PX
    ctx.lineWidth = 3 + random() * 4
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 20 + random() * 30, y + (random() - 0.5) * 16)
    ctx.stroke()
  }
}

const DRAW: Record<FinishTextureKind, Draw> = { grit: drawGrit, wood: drawWood, chalk: drawChalk }

/** A disc drawn on every side it crosses, so the texture tiles without a seam */
function wrappedDisc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (const dx of [-TEXTURE_PX, 0, TEXTURE_PX]) {
    for (const dy of [-TEXTURE_PX, 0, TEXTURE_PX]) {
      ctx.beginPath()
      ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

/** mulberry32: a small seeded generator, so pool textures are the same every visit */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
