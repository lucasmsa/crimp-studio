import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { HoldSelectionBox } from '../HoldSelectionBox'

afterEach(cleanup)

it('renders the drag overlay in ordinary DOM without a Three scene', () => {
  const { rerender } = render(<HoldSelectionBox rectangle={{ start: { x: 300, y: 250 }, end: { x: 50, y: 80 } }} />)
  expect(screen.getByTestId('hold-selection-box')).toHaveStyle({ left: '50px', top: '80px', width: '250px', height: '170px' })
  expect(screen.getByTestId('hold-selection-box')).toHaveAttribute('aria-hidden', 'true')
  rerender(<HoldSelectionBox rectangle={null} />)
  expect(screen.queryByTestId('hold-selection-box')).toBeNull()
})
