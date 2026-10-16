/**
 * Where the baked hold pictures live. They are rendered once by
 * tools/thumbs/capture.mjs from the editor's own materials, so the hold card
 * shows what a hold looks like without running a second 3D scene.
 */
const THUMB_DIR = `${import.meta.env.BASE_URL}thumbs/`

/** Square size the pictures are baked at, in px, at 1x */
export const THUMB_SIZE = 128

/* Model tiles draw at about 90 CSS px on the desktop card and 105 on a phone,
   so a 3x screen needs a 384px file */
export const TILE_DENSITIES = [1, 2, 3] as const

/** The rendered width of a model tile, for the browser to pick a density */
export const TILE_SIZES_ATTR = '(max-width: 767px) 105px, 90px'

/** The baked file for a picture at a pixel density: model-x.webp, model-x@2x.webp */
export function thumbFileName(file: string, density: number): string {
  return density === 1 ? `${file}.webp` : `${file}@${density}x.webp`
}

export function modelThumbUrl(variant: string): string {
  return `${THUMB_DIR}${thumbFileName(`model-${variant}`, 1)}`
}

export function modelThumbSrcSet(variant: string): string {
  return TILE_DENSITIES.map((density) => `${THUMB_DIR}${thumbFileName(`model-${variant}`, density)} ${THUMB_SIZE * density}w`).join(', ')
}

/** Columns for a type's model tiles: four models fill one row instead of leaving one alone on a second */
export function modelTileColumns(modelCount: number): 3 | 4 {
  return modelCount === 4 ? 4 : 3
}
