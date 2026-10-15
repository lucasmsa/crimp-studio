import type { HoldFinish } from '@/stores/wallStore'
import type { VolumeFamily } from '../config/volumeFamilies'

/**
 * Where the baked hold pictures live. They are rendered once by
 * tools/thumbs/capture.mjs from the editor's own materials, so the hold card
 * shows what a hold looks like without running a second 3D scene.
 */
const THUMB_DIR = `${import.meta.env.BASE_URL}thumbs/`

/** Square size the pictures are baked at, in px */
export const THUMB_SIZE = 128

export function modelThumbUrl(variant: string): string {
  return `${THUMB_DIR}model-${variant}.webp`
}

export function familyThumbUrl(family: VolumeFamily): string {
  return `${THUMB_DIR}family-${family}.webp`
}

export function finishThumbUrl(finish: HoldFinish): string {
  return `${THUMB_DIR}finish-${finish}.webp`
}

export const CHALK_THUMB_URL = `${THUMB_DIR}chalk.webp`
