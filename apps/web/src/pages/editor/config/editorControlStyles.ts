/** Sticker-style states for the hold type selector (ADR-005) */

export const holdTypeButtonBase =
  'flex items-center justify-center gap-1.5 border-2 border-foreground px-1.5 py-2 md:py-1.5 ' +
  'font-heading text-xs font-semibold uppercase tracking-wide cursor-pointer transition-all'

export const holdTypeButtonStates = {
  /** Selected controls use the action color, independently of wall material. */
  selected: 'bg-primary text-primary-foreground translate-x-0.5 translate-y-0.5 shadow-none',
  idle:
    'bg-card text-foreground shadow-[3px_3px_0_0_var(--color-foreground)] ' +
    'hover:-translate-y-0.5 hover:shadow-[3px_4px_0_0_var(--color-foreground)]',
  /**
   * A change the wall cannot take. Flat, faded, and cursor-not-allowed, but it
   * keeps its pointer events: `pointer-events-none` takes the cursor and the
   * title tooltip with it, and the reason is the point (ADR-008)
   */
  unavailable: 'bg-card text-foreground opacity-40 shadow-none cursor-not-allowed',
} as const

/** Which of the three a button is in. Disabled wins: an unavailable control does
    not also read as the current one */
export function controlState(state: { selected?: boolean; unavailable?: boolean }): string {
  if (state.unavailable) return holdTypeButtonStates.unavailable
  return state.selected ? holdTypeButtonStates.selected : holdTypeButtonStates.idle
}

/**
 * States for a joined segmented control: fill only. A pressed sticker shifts by
 * its shadow, which on joined segments knocks the selected one out of line.
 */
export function segmentState(state: { selected?: boolean }): string {
  return state.selected
    ? 'bg-primary text-primary-foreground'
    : 'bg-card text-foreground hover:bg-primary/10'
}

/**
 * Readout chips in the status strip. They sit on the scene rather than on the
 * page, and the scene is deep-water blue in either theme, so they carry their
 * own card fill: muted text straight on that blue is under 2:1.
 */
export const countChip =
  'inline-block border-2 border-foreground bg-card px-2.5 py-1 font-heading text-xs ' +
  'font-semibold uppercase tracking-wider text-foreground'

export const sectionLabel =
  'font-heading text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground'

/** Poster chrome: the box every floating editor control lives in (ADR-005) */
export const chromePanel =
  'border-2 border-foreground bg-card ' +
  'shadow-[4px_4px_0_0_var(--color-foreground)]'

/**
 * A control's readout line: the seam a bend runs on, a measurement, a name.
 * Muted rather than accent: the pastel accent on a card is under 2:1.
 */
export const readoutLine =
  'font-mono text-[11px] uppercase tracking-wider text-muted-foreground'

/**
 * Why a pressed control is greyed out, on a selection card: a strip stuck to
 * the bottom of the card's scroll area, gone while it has nothing to say
 */
export const reasonLine =
  'sticky bottom-0 -mx-3 -mb-3 border-t-2 border-foreground bg-card px-3 py-2 text-xs text-foreground empty:hidden'

/** A text action under a swatch row that spreads the colour: one step beyond the pick */
export const swatchAction =
  'cursor-pointer text-left font-body text-xs font-medium text-foreground underline ' +
  'decoration-2 underline-offset-4 hover:decoration-primary'

/** A picture button on the hold card: a baked render with its name under it */
export const pictureTile =
  'flex min-w-0 cursor-pointer flex-col items-stretch border-2 border-foreground transition-all ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

export const pictureTileLabel =
  'truncate px-0.5 py-0.5 text-center font-heading text-[11px] font-semibold uppercase leading-[14px]'

/** A short button on the hold card: smaller type than the rail so three sit on a row */
export const cardChip =
  'flex min-w-0 items-center justify-center gap-1 whitespace-nowrap border-2 border-foreground px-1 py-1.5 ' +
  'font-heading text-[11px] font-semibold uppercase leading-[14px] cursor-pointer transition-all ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

/** Model tile grid by column count; literal classes so Tailwind keeps both */
export const modelTileGrid = { 3: 'grid-cols-3', 4: 'grid-cols-4' } as const
