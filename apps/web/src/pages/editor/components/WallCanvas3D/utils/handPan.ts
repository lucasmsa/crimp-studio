/**
 * The hand, as in an image editor: Space held turns a left drag into a pan, and
 * a middle drag always pans. Kept as a pure state machine so the key, pointer
 * and focus rules are testable without a canvas.
 */
export interface HandPanState {
  /** Space is held and the hand took it */
  space: boolean
  /** A pan drag in progress, and what started it */
  drag: 'space' | 'middle' | null
  /** A pan happened while this Space was held, so its release must not click a focused button */
  panned: boolean
}

export type HandPanEvent =
  | { kind: 'spaceDown'; busy: boolean }
  | { kind: 'spaceUp' }
  | { kind: 'pointerDown'; button: number }
  | { kind: 'pointerUp' }
  | { kind: 'blur' }

export const HAND_PAN_IDLE: HandPanState = { space: false, drag: null, panned: false }

const LEFT_BUTTON = 0
const MIDDLE_BUTTON = 1

export function stepHandPan(state: HandPanState, event: HandPanEvent): HandPanState {
  switch (event.kind) {
    case 'spaceDown':
      /* Space pressed mid-drag (a hold carried, a box drawn, an orbit) leaves that drag alone */
      if (state.space || event.busy) return state
      return { ...state, space: true, panned: false }
    case 'spaceUp':
      if (!state.space) return state
      return { ...state, space: false, panned: false }
    case 'pointerDown':
      if (state.drag) return state
      if (event.button === MIDDLE_BUTTON) return { ...state, drag: 'middle', panned: state.space || state.panned }
      if (event.button === LEFT_BUTTON && state.space) return { ...state, drag: 'space', panned: true }
      return state
    case 'pointerUp':
      return state.drag ? { ...state, drag: null } : state
    case 'blur':
      return HAND_PAN_IDLE
  }
}

/** While the hand is out, clicks reach no hold, panel or selection gesture */
export function handPanActive(state: HandPanState): boolean {
  return state.space || state.drag !== null
}

export function handPanCursor(state: HandPanState): 'grab' | 'grabbing' | null {
  if (state.drag) return 'grabbing'
  return state.space ? 'grab' : null
}

/** The left button keeps panning until its drag ends, even if Space is let go first */
export function leftButtonPans(state: HandPanState): boolean {
  return state.space || state.drag === 'space'
}

/** A focused button activates on Space's release, which a pan has to cancel */
export function activatesOnSpace(target: EventTarget | null): boolean {
  return target instanceof HTMLButtonElement
}
