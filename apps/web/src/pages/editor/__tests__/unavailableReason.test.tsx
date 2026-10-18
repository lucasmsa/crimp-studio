import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import type { Hold } from '@/stores/wallStore'
import { UNAVAILABLE_REASON_MS } from '@/stores/unavailableReason'
import { ToolRail } from '../components/ToolRail'
import { SelectionPanel } from '../components/SelectionPanel'
import { measureHoldFootprint, measureWorstCaseFootprint } from '../components/WallCanvas3D/utils/holdFootprint'
import { getModelVariants } from '../components/WallCanvas3D/utils/holdModels'
import { faceMount } from '@crimp-studio/wall-geometry'

const store = () => useWallStore.getState()
const NO_ROOM = 'There is no room for that where this hold sits'

function crimp(id: string, u: number, v: number): Hold {
  const variant = getModelVariants('crimp')[0].variant
  return {
    id,
    type: 'crimp',
    mount: faceMount(store().wall.faces.rootId),
    u,
    v,
    size: 10,
    variant,
    collisionBox: measureHoldFootprint('crimp', variant, 10),
  }
}

/** A crimp with a neighbour close enough that no volume fits in its place */
function boxedInCrimp() {
  const box = measureWorstCaseFootprint('crimp', 10)
  const hold = crimp('moving', 150, 200)
  const neighbour = crimp('neighbour', 150 + box.halfW * 2 + 2, 200)
  useWallStore.setState({ wall: { ...store().wall, holds: [hold, neighbour] } })
  store().setEditorMode('select')
  store().selectHolds(['moving'])
}

describe('an unavailable control says why when pressed, not only on hover', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    store().replaceWall(createDefaultWall())
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('writes the reason for a refused type into the rail for a few seconds', () => {
    boxedInCrimp()
    render(<ToolRail />)
    const volume = screen.getByTestId('place-hold-type-volume')
    expect(volume).toHaveAttribute('aria-disabled', 'true')
    expect(volume).toHaveAttribute('title', NO_ROOM)

    fireEvent.click(volume)

    expect(within(screen.getByTestId('tool-rail')).getByRole('status')).toHaveTextContent(NO_ROOM)
    expect(store().wall.holds.find((hold) => hold.id === 'moving')?.type).toBe('crimp')
    act(() => vi.advanceTimersByTime(UNAVAILABLE_REASON_MS))
    expect(within(screen.getByTestId('tool-rail')).queryByText(NO_ROOM)).not.toBeInTheDocument()
  })

  it('writes the reason for a refused model onto the hold card', () => {
    const hold = crimp('moving', 150, 200)
    const wide = getModelVariants('crimp')
      .map((model) => ({ variant: model.variant, box: measureHoldFootprint('crimp', model.variant, 10) }))
      .reduce((a, b) => (a.box.halfW > b.box.halfW ? a : b))
    const neighbour = crimp('neighbour', 150 + hold.collisionBox!.halfW + wide.box.halfW, 200)
    useWallStore.setState({ wall: { ...store().wall, holds: [hold, neighbour] } })
    store().setEditorMode('select')
    store().selectHolds(['moving'])
    render(<SelectionPanel />)
    const tile = screen.getByTestId(`place-variant-${wide.variant}`)
    expect(tile).toHaveAttribute('aria-disabled', 'true')

    fireEvent.click(tile)

    expect(within(screen.getByTestId('hold-popover')).getByRole('status')).toHaveTextContent(NO_ROOM)
    expect(store().wall.holds.find((candidate) => candidate.id === 'moving')?.variant).toBe(hold.variant)
  })

  it('keeps an available control doing its job without a reason', () => {
    boxedInCrimp()
    render(<ToolRail />)

    fireEvent.click(screen.getByTestId('place-hold-type-crimp'))

    expect(within(screen.getByTestId('tool-rail')).queryByText(NO_ROOM)).not.toBeInTheDocument()
  })
})
