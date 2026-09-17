export const scanSteps = [
  { key: 'shoot' },
  { key: 'detect' },
  { key: 'beta' },
] as const

/** Repeated copies fill the tape; its second half is hidden from assistive technology. */
export const marqueeCopies = [0, 1, 2, 3, 4, 5, 6, 7] as const
export const marqueeHalves = [
  { key: 'first', hidden: false },
  { key: 'repeat', hidden: true },
] as const
