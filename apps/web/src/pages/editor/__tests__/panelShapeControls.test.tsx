import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import '@/i18n'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { signatureOf } from '@/lib/walls/document'
import { SelectionPanel } from '../components/SelectionPanel'
import { shapeFromControl } from '../components/SelectionPanel/utils/panelShapeControls'

describe('local panel controls', () => {
  beforeEach(() => {
    useWallStore.getState().replaceWall(createDefaultWall())
    useWallStore.temporal.getState().clear()
    useWallStore.getState().selectFace(useWallStore.getState().wall.faces.rootId)
  })
  afterEach(cleanup)

  it('previews depth without changing the saved document and commits once on release', () => {
    const before = signatureOf(useWallStore.getState().wall)
    render(<SelectionPanel />)

    fireEvent.change(screen.getByTestId('shape-depth'), { target: { value: '80' } })

    expect(useWallStore.getState().shapePreview?.clear).toBe(true)
    expect(screen.getByTestId('shape-depth-value')).toHaveTextContent('80 cm')
    expect(signatureOf(useWallStore.getState().wall)).toBe(before)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)

    fireEvent.pointerUp(screen.getByTestId('shape-depth'))

    expect(useWallStore.getState().shapePreview).toBeNull()
    const wall = useWallStore.getState().wall
    expect(wall.faces.byId[wall.faces.rootId].shape?.depth).toBe(80)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
  })

  it('shows an off-panel hold conflict and rejects taper without moving the hold', () => {
    const state = useWallStore.getState()
    state.addHold(state.wall.faces.rootId, 50, 250)
    state.beginShape(state.wall.faces.rootId)
    state.previewShape({ depth: 80, taper: 1, tilt: 0 })
    state.commitShape()
    const before = signatureOf(useWallStore.getState().wall)
    const history = useWallStore.temporal.getState().pastStates.length
    render(<SelectionPanel />)

    fireEvent.change(screen.getByTestId('shape-taper'), { target: { value: '40' } })

    expect(screen.getByTestId('shape-conflict')).toHaveTextContent('A hold would leave its panel')
    expect(screen.getByTestId('shape-taper')).toHaveAttribute('aria-invalid', 'true')
    fireEvent.pointerUp(screen.getByTestId('shape-taper'))

    expect(signatureOf(useWallStore.getState().wall)).toBe(before)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(history)
    expect(screen.queryByTestId('shape-conflict')).not.toBeInTheDocument()
  })

  it('keeps one focused run of arrow keys as a single undo step', () => {
    render(<SelectionPanel />)
    const depth = screen.getByTestId('shape-depth')
    depth.focus()

    for (let value = 1; value <= 5; value++) {
      fireEvent.keyDown(depth, { key: 'ArrowRight' })
      fireEvent.change(depth, { target: { value: String(value * 10) } })
      fireEvent.keyUp(depth, { key: 'ArrowRight' })
    }

    const wall = useWallStore.getState().wall
    expect(wall.faces.byId[wall.faces.rootId].shape?.depth).toBe(50)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)

    fireEvent.blur(depth)
    fireEvent.keyDown(depth, { key: 'ArrowRight' })
    fireEvent.change(depth, { target: { value: '60' } })
    fireEvent.keyUp(depth, { key: 'ArrowRight' })
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(2)
  })

  it('closes the popover on Escape from a slider with nothing to cancel', () => {
    render(<SelectionPanel />)

    fireEvent.keyDown(screen.getByTestId('shape-depth'), { key: 'Escape' })

    expect(useWallStore.getState().selectedFaceId).toBeNull()
  })

  it('says why front size and tilt wait for a depth', () => {
    render(<SelectionPanel />)

    for (const key of ['taper', 'tilt']) {
      const input = screen.getByTestId(`shape-${key}`)
      expect(input).toBeDisabled()
      expect(input).toHaveAttribute('aria-describedby', 'shape-needs-depth')
      expect(input.className).not.toMatch(/opacity/)
    }
    expect(screen.getByTestId('shape-needs-depth')).toHaveTextContent('Set a depth first')

    fireEvent.change(screen.getByTestId('shape-depth'), { target: { value: '40' } })
    expect(screen.queryByTestId('shape-needs-depth')).not.toBeInTheDocument()
  })

  it('commits keyboard edits and cancels Escape or a window blur', () => {
    render(<SelectionPanel />)
    const depth = screen.getByTestId('shape-depth')
    fireEvent.keyDown(depth, { key: 'ArrowLeft' })
    fireEvent.change(depth, { target: { value: '-80' } })
    fireEvent.keyUp(depth, { key: 'ArrowLeft' })
    const saved = signatureOf(useWallStore.getState().wall)
    expect(useWallStore.getState().wall.faces.byId[useWallStore.getState().wall.faces.rootId].shape?.depth).toBe(-80)

    fireEvent.change(depth, { target: { value: '-120' } })
    fireEvent.keyDown(depth, { key: 'Escape' })
    expect(useWallStore.getState().shapePreview).toBeNull()
    expect(signatureOf(useWallStore.getState().wall)).toBe(saved)

    fireEvent.change(depth, { target: { value: '-100' } })
    fireEvent.blur(window)
    expect(useWallStore.getState().shapePreview).toBeNull()
    expect(signatureOf(useWallStore.getState().wall)).toBe(saved)
  })

  it('gives a side paint controls and a path back to the front', () => {
    const state = useWallStore.getState()
    const id = state.wall.faces.rootId
    state.beginShape(id)
    state.previewShape({ depth: 80, taper: 1, tilt: 0 })
    state.commitShape()
    state.selectFace(`${id}:side:1:0`)
    render(<SelectionPanel />)

    expect(screen.queryByTestId('shape-depth')).not.toBeInTheDocument()
    expect(screen.queryByTestId('face-angle-value')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('panel-swatches-slate'))
    expect(useWallStore.getState().wall.faces.byId[id].shape?.sideColors?.[`${id}:side:1:0`]).toBeDefined()

    fireEvent.click(screen.getByTestId('shape-edit-front'))
    expect(screen.getByTestId('shape-depth')).toBeInTheDocument()
    expect(useWallStore.getState().selectedFaceId).toBe(id)
  })

  it('cancels an unfinished control gesture when its card unmounts', () => {
    const { unmount } = render(<SelectionPanel />)
    fireEvent.change(screen.getByTestId('shape-depth'), { target: { value: '100' } })
    act(() => unmount())
    expect(useWallStore.getState().shapePreview).toBeNull()
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('cancels a preview when focus leaves before the gesture is released', () => {
    render(<SelectionPanel />)
    const before = signatureOf(useWallStore.getState().wall)
    const depth = screen.getByTestId('shape-depth')
    fireEvent.change(depth, { target: { value: '100' } })

    fireEvent.blur(depth)

    expect(useWallStore.getState().shapePreview).toBeNull()
    expect(signatureOf(useWallStore.getState().wall)).toBe(before)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('flattens all shape parameters while retaining side paint', () => {
    const sideColors = { side: '#123456' }
    expect(shapeFromControl({ depth: 80, taper: 0.6, tilt: 20, sideColors }, 'depth', 0))
      .toEqual({ depth: 0, taper: 1, tilt: 0, sideColors })
  })
})
