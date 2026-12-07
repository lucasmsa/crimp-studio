import type { HoldSwatch } from '@/pages/editor/config/holdSwatches'

/**
 * The colour a new problem wears: the first one no kept problem uses, so two
 * problems on the wall never look alike until every colour is taken; after
 * that they repeat in order.
 */
export function nextProblemSwatch(swatches: HoldSwatch[], usedColors: string[]): HoldSwatch {
  const used = new Set(usedColors.map((color) => color.toLowerCase()))
  return swatches.find((swatch) => !used.has(swatch.hex.toLowerCase())) ?? swatches[usedColors.length % swatches.length]
}
