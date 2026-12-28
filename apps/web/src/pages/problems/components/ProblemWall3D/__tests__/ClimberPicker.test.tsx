import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { useClimberLook } from '../../../hooks/useClimberLook'
import { ClimberPicker } from '../ClimberPicker'

function Picker() {
  const { look, pick } = useClimberLook()
  return <ClimberPicker look={look} onPick={pick} />
}
const picked = () => screen.getAllByRole('radio').filter((option) => option.getAttribute('aria-checked') === 'true').map((option) => option.textContent)

beforeEach(async () => {
  localStorage.clear()
  await i18n.changeLanguage('en-US')
})
afterEach(cleanup)

describe('who climbs', () => {
  it('starts with the man and offers the woman and the mannequin', () => {
    render(<Picker />)

    expect(screen.getAllByRole('radio').map((option) => option.textContent)).toEqual(['Man', 'Woman', 'Mannequin'])
    expect(picked()).toEqual(['Man'])
  })

  it('remembers the choice for the next visit', () => {
    render(<Picker />)
    fireEvent.click(screen.getByRole('radio', { name: 'Woman' }))
    expect(picked()).toEqual(['Woman'])

    cleanup()
    render(<Picker />)

    expect(picked()).toEqual(['Woman'])
  })

  it('goes back to the man when what was saved is no climber', () => {
    localStorage.setItem('crimp.problems.climber', 'yeti')
    render(<Picker />)
    expect(picked()).toEqual(['Man'])
  })

  it.each(['pt-BR', 'es-MX'])('has every word in %s', async (language) => {
    await i18n.changeLanguage(language)
    render(<Picker />)
    expect(screen.getByTestId('climber-picker').outerHTML).not.toMatch(/problems\./)
  })
})
