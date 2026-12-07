import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { colors } from '@/lib/colors'
import type { TapeLabel } from '../utils/problemMarks'
import { drawTape } from '../utils/drawTape'

const PX_PER_M = 1600
const textures = new Map<string, THREE.CanvasTexture>()

/**
 * A strip of masking tape as a texture, one per size and label, shared by every
 * strip that looks the same. The lettering waits for Anton to load and redraws,
 * since a canvas draws with whatever face is ready at the time.
 */
export function useTapeTexture(lengthM: number, widthM: number, label: TapeLabel, text: string): THREE.CanvasTexture {
  const invalidate = useThree((state) => state.invalidate)
  const key = `${lengthM}x${widthM}:${label ?? ''}:${text}`

  const texture = useMemo(() => {
    const cached = textures.get(key)
    if (cached) return cached
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(lengthM * PX_PER_M)
    canvas.height = Math.round(widthM * PX_PER_M)
    drawTape(canvas, { fill: colors.problem.tape, ink: colors.problem.ink, text })
    const made = new THREE.CanvasTexture(canvas)
    made.colorSpace = THREE.SRGBColorSpace
    made.anisotropy = 4
    textures.set(key, made)
    return made
  }, [key, lengthM, widthM, text])

  useEffect(() => {
    if (!text) return
    let live = true
    document.fonts?.load(`${Math.round(widthM * PX_PER_M * 0.6)}px Anton`).then(() => {
      if (!live) return
      drawTape(texture.image as HTMLCanvasElement, { fill: colors.problem.tape, ink: colors.problem.ink, text })
      texture.needsUpdate = true
      invalidate()
    })
    return () => {
      live = false
    }
  }, [texture, text, widthM, invalidate])

  return texture
}
