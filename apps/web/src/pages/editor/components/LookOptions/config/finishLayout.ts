import type { HoldFinish } from '@/stores/wallStore'

/**
 * Finish buttons on the rail's two-column grid. Dual-tex takes the last row on
 * its own: "Dupla textura" and "Doble textura" are wider than half the rail,
 * and a third of it wrapped even the English label.
 */
export const FINISH_LAYOUT: { finish: HoldFinish; wide: boolean }[] = [
  { finish: 'plain', wide: false },
  { finish: 'wood', wide: false },
  { finish: 'dualtex', wide: true },
]
