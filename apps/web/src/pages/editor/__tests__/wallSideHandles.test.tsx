import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import '@/i18n'
import { faceMount } from '@crimp-studio/wall-geometry'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useUnavailableReasonStore } from '@/stores/unavailableReason'
import { WallSideHandles } from '../components/WallCanvas3D/components/WallSideHandles'
import { publishWallSideAnchor } from '../components/WallCanvas3D/utils/wallSideAnchors'

const store = () => useWallStore.getState()

/* The scene is not drawn here, so the right side's projection is published by hand:
   its middle at x 600, and 100cm further out 60px to the right */
function publishRightSide() {
  publishWallSideAnchor('right', {
    x: 600, y: 300, outwardX: 660, outwardY: 300, fromX: 600, fromY: 500, toX: 600, toY: 100,
    onScreen: true, measure: 'wide', lengthCm: 0,
  })
}

describe('the wall\'s side handles (ADR-020)', () => {
  beforeEach(() => {
    store().replaceWall(createDefaultWall())
    useUnavailableReasonStore.setState({ reason: null })
    store().setEditorMode('shape')
    publishRightSide()
  })
  afterEach(cleanup)

  it('shows the three handles in Shape Panels only', () => {
    const { rerender } = render(<WallSideHandles />)

    expect(['left', 'right', 'top'].map((side) => screen.getByTestId(`wall-side-${side}`).getAttribute('aria-label')))
      .toEqual(['Left side of the wall', 'Right side of the wall', 'Top of the wall'])

    act(() => store().setEditorMode('holds'))
    rerender(<WallSideHandles />)

    expect(screen.queryByTestId('wall-side-right')).not.toBeInTheDocument()
  })

  it('drags the right side out, says the width it would land at, and lands it on release', () => {
    render(<WallSideHandles />)
    const handle = screen.getByTestId('wall-side-right')

    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 600, clientY: 300 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 630, clientY: 300 })

    expect(store().heldWallResize).toMatchObject({ side: 'right', delta: 50 })
    expect(screen.getByTestId('wall-side-chip')).toHaveTextContent('4.50 m wide')

    fireEvent.pointerUp(handle, { pointerId: 1 })

    expect(store().wall.width).toBe(450)
    expect(store().heldWallResize).toBeNull()
  })

  it('counts the holds a shrink would take off, in the chip', () => {
    useWallStore.setState((state) => ({ wall: { ...state.wall, holds: [
      { id: 'edge', type: 'jug', mount: faceMount(state.wall.faces.rootId), u: 390, v: 200, size: 10, collisionBox: { halfW: 8, halfH: 8, depth: 8 } },
    ] } }))
    render(<WallSideHandles />)
    const handle = screen.getByTestId('wall-side-right')

    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 600, clientY: 300 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 588, clientY: 300 })

    expect(screen.getByTestId('wall-side-takes')).toHaveTextContent('Takes 1 hold')
  })

  it('goes red and says why past the limit, and snaps back on release', () => {
    render(<WallSideHandles />)
    const handle = screen.getByTestId('wall-side-right')
    const before = store().wall

    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 600, clientY: 300 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 600 + 0.6 * 1700, clientY: 300 })

    expect(screen.getByTestId('wall-side-refusal')).toHaveTextContent('Walls run 1 to 20 m wide and 1 to 8 m tall')

    fireEvent.pointerUp(handle, { pointerId: 1 })

    expect(store().wall).toBe(before)
  })

  it('moves the side 5cm a press with the arrow keys, and says why when it cannot', () => {
    render(<WallSideHandles />)
    const top = screen.getByTestId('wall-side-top')

    fireEvent.keyDown(top, { key: 'ArrowUp' })

    expect(store().wall.height).toBe(505)

    for (let i = 0; i < 59; i++) fireEvent.keyDown(top, { key: 'ArrowUp' })

    expect(store().wall.height).toBe(800)
    expect(useUnavailableReasonStore.getState().reason).toBeNull()

    fireEvent.keyDown(top, { key: 'ArrowUp' })

    expect(store().wall.height).toBe(800)
    expect(useUnavailableReasonStore.getState().reason?.text).toBe('Walls run 1 to 20 m wide and 1 to 8 m tall')
  })
})
