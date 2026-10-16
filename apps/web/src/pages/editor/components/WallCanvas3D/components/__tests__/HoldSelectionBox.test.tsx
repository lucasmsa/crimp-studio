import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { useSelectionRectangleStore } from '@/stores/selectionRectangle'
import { HoldSelectionBox } from '../HoldSelectionBox'

afterEach(() => {
  cleanup()
  useSelectionRectangleStore.getState().setRectangle(null)
})

it('draws the rectangle the store holds, in ordinary DOM without a Three scene', () => {
  render(<HoldSelectionBox />)
  expect(screen.queryByTestId('hold-selection-box')).toBeNull()

  act(() => useSelectionRectangleStore.getState().setRectangle({ start: { x: 300, y: 250 }, end: { x: 50, y: 80 } }))
  expect(screen.getByTestId('hold-selection-box')).toHaveStyle({ left: '50px', top: '80px', width: '250px', height: '170px' })
  expect(screen.getByTestId('hold-selection-box')).toHaveAttribute('aria-hidden', 'true')

  act(() => useSelectionRectangleStore.getState().setRectangle(null))
  expect(screen.queryByTestId('hold-selection-box')).toBeNull()
})
