import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import '@/i18n'
import i18n from '@/i18n'
import { createDefaultWall, useWallStore, type DrawnSeam } from '@/stores/wallStore'
import { useSeamChip } from '../useSeamChip'

const seam = (overrides: Partial<DrawnSeam>): DrawnSeam => ({
  tool: 'trim', faceId: 'f', anchor: [0, 0], seam: { a: [0, 0], b: [0, 10] }, angleDeg: 90, clear: true,
  blockedHoldIds: [], blockedFaceIds: [], offcut: [], leavingHoldIds: [], leavingFaceIds: [], ...overrides,
})

beforeEach(async () => {
  await i18n.changeLanguage('en-US')
  useWallStore.getState().replaceWall(createDefaultWall())
})
afterEach(() => {
  cleanup()
  useWallStore.setState({ drawnSeam: null })
})

it('says what a trim takes along, and why a box refuses the seam', () => {
  const { result } = renderHook(() => useSeamChip())

  act(() => useWallStore.setState({ drawnSeam: seam({ leavingFaceIds: ['a'], leavingHoldIds: ['1', '2', '3', '4', '5', '6', '7', '8'] }) }))
  expect(result.current.takes).toBe('Takes 1 panel, 8 holds')
  expect(result.current.refusal).toBeNull()

  act(() => useWallStore.setState({ drawnSeam: seam({ leavingHoldIds: ['1'] }) }))
  expect(result.current.takes).toBe('Takes 1 hold')

  act(() => useWallStore.setState({ drawnSeam: seam({ tool: 'blade', clear: false, reason: 'shaped' }) }))
  expect(result.current.takes).toBeNull()
  expect(result.current.refusal).toMatch(/The box would not fit on the piece that keeps it/)
})
