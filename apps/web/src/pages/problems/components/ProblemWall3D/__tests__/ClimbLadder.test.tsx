import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import type { ClimbRow } from '../../../utils/climbRows'
import { ClimbLadder } from '../ClimbLadder'

const row = (over: Partial<ClimbRow>): ClimbRow => ({ hand: 'RH', hold: 'crimp', isMatch: false, isTop: false, isJump: false, isCrux: false, feet: null, startsAt: 0, endsAt: 1, ...over })
const ROWS = [
  row({ hand: null, hold: 'jug', feet: { LF: { at: 'floor' }, RF: { at: 'floor' } } }),
  row({ feet: { LF: { at: 'hold', hold: 'pinch', id: 'p' }, RF: { at: 'flag' } } }),
  row({ hand: 'LH', isMatch: true }),
  row({ hand: 'LH', hold: 'jug', isJump: true, isCrux: true, feet: { LF: { at: 'off' }, RF: { at: 'off' } } }),
  row({ isTop: true, feet: { LF: { at: 'start' }, RF: { at: 'start' } } }),
]
const show = (current = 0, onRow = vi.fn()) => {
  render(<ClimbLadder rows={ROWS} current={current} onRow={onRow} />)
  return { onRow, buttons: within(screen.getByTestId('climb-ladder')).getAllByRole('button') }
}

beforeEach(() => i18n.changeLanguage('en-US'))
afterEach(cleanup)

describe('ClimbLadder', () => {
  it('names every move in full for a screen reader, start first', () => {
    const { buttons } = show()

    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Start: jug. Feet on the floor',
      'Move 1, right hand: crimp. Left foot on the pinch, right foot flags',
      'Move 2, left hand: match',
      'Move 3, left hand: jump, jug. Feet come off. CRUX',
      'Move 4, right hand: top. Both feet on the start hold',
    ])
  })

  it('marks the move the climber is on', () => {
    const { buttons } = show(3)

    expect(buttons.map((button) => button.getAttribute('aria-current'))).toEqual([null, null, null, 'step', null])
  })

  it('asks for the pressed move', () => {
    const { buttons, onRow } = show()

    fireEvent.click(buttons[3])

    expect(onRow).toHaveBeenCalledWith(3)
  })

  it.each(['pt-BR', 'es-MX'])('has every word in %s', async (language) => {
    await i18n.changeLanguage(language)
    show()
    expect(screen.getByTestId('climb-ladder').outerHTML).not.toMatch(/problems\./)
  })
})
