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

    fireEvent.change(screen.getByTestId('shape-depth'), { target: { value: '40' } })

    expect(useWallStore.getState().shapePreview?.clear).toBe(true)
    expect(screen.getByTestId('shape-depth-value')).toHaveTextContent('40 cm out')
    expect(signatureOf(useWallStore.getState().wall)).toBe(before)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)

    fireEvent.pointerUp(screen.getByTestId('shape-depth'))

    expect(useWallStore.getState().shapePreview).toBeNull()
    const wall = useWallStore.getState().wall
    expect(wall.faces.byId[wall.faces.rootId].shape?.depth).toBe(40)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
  })

  it('shows why a tilt is refused and restores the box on release', () => {
    const state = useWallStore.getState()
    state.beginShape(state.wall.faces.rootId)
    state.previewShape({ depth: 50, tilt: 0 })
    state.commitShape()
    const before = signatureOf(useWallStore.getState().wall)
    const history = useWallStore.temporal.getState().pastStates.length
    render(<SelectionPanel />)

    /* A 5 m front tilted 15 degrees rises 134 cm: far past the 60 cm frame */
    fireEvent.change(screen.getByTestId('shape-tilt'), { target: { value: '15' } })

    expect(screen.getByTestId('shape-conflict')).toHaveTextContent('No part of the box may sit more than 60 cm off the wall')
    expect(screen.getByTestId('shape-tilt')).toHaveAttribute('aria-invalid', 'true')
    fireEvent.pointerUp(screen.getByTestId('shape-tilt'))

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

  it('says why tilt waits for a depth', () => {
    render(<SelectionPanel />)

    for (const key of ['tilt']) {
      const input = screen.getByTestId(`shape-${key}`)
      expect(input).toBeDisabled()
      expect(input).toHaveAttribute('aria-describedby', 'shape-needs-depth')
      expect(input.className).not.toMatch(/opacity/)
    }
    expect(screen.getByTestId('shape-needs-depth')).toHaveTextContent('Set a depth first')
    expect(screen.getByTestId('shape-sides-15')).toBeDisabled()
    expect(screen.getByRole('group', { name: 'Sides' })).toHaveAttribute('aria-describedby', 'shape-needs-depth')

    fireEvent.change(screen.getByTestId('shape-depth'), { target: { value: '40' } })
    expect(screen.queryByTestId('shape-needs-depth')).not.toBeInTheDocument()
  })

  it('commits keyboard edits and cancels Escape or a window blur', () => {
    render(<SelectionPanel />)
    const depth = screen.getByTestId('shape-depth')
    fireEvent.keyDown(depth, { key: 'ArrowLeft' })
    fireEvent.change(depth, { target: { value: '-50' } })
    fireEvent.keyUp(depth, { key: 'ArrowLeft' })
    const saved = signatureOf(useWallStore.getState().wall)
    expect(useWallStore.getState().wall.faces.byId[useWallStore.getState().wall.faces.rootId].shape?.depth).toBe(-50)

    fireEvent.change(depth, { target: { value: '-60' } })
    fireEvent.keyDown(depth, { key: 'Escape' })
    expect(useWallStore.getState().shapePreview).toBeNull()
    expect(signatureOf(useWallStore.getState().wall)).toBe(saved)

    fireEvent.change(depth, { target: { value: '-40' } })
    fireEvent.blur(window)
    expect(useWallStore.getState().shapePreview).toBeNull()
    expect(signatureOf(useWallStore.getState().wall)).toBe(saved)
  })

  it('gives a side paint controls and a path back to the front', () => {
    const state = useWallStore.getState()
    const id = state.wall.faces.rootId
    state.beginShape(id)
    state.previewShape({ depth: 50, tilt: 0 })
    state.commitShape()
    state.selectFace(`${id}:side:1`)
    render(<SelectionPanel />)

    expect(screen.queryByTestId('shape-depth')).not.toBeInTheDocument()
    expect(screen.queryByTestId('face-angle-value')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('panel-swatches-slate'))
    expect(useWallStore.getState().wall.faces.byId[id].shape?.sideColors?.[`${id}:side:1`]).toBeDefined()

    fireEvent.click(screen.getByTestId('shape-edit-front'))
    expect(screen.getByTestId('shape-depth')).toBeInTheDocument()
    expect(useWallStore.getState().selectedFaceId).toBe(id)
  })

  it('cancels an unfinished control gesture when its card unmounts', () => {
    const { unmount } = render(<SelectionPanel />)
    fireEvent.change(screen.getByTestId('shape-depth'), { target: { value: '40' } })
    act(() => unmount())
    expect(useWallStore.getState().shapePreview).toBeNull()
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('cancels a preview when focus leaves before the gesture is released', () => {
    render(<SelectionPanel />)
    const before = signatureOf(useWallStore.getState().wall)
    const depth = screen.getByTestId('shape-depth')
    fireEvent.change(depth, { target: { value: '40' } })

    fireEvent.blur(depth)

    expect(useWallStore.getState().shapePreview).toBeNull()
    expect(signatureOf(useWallStore.getState().wall)).toBe(before)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('reads each slider as what it does to the box, stepping through the kit by 5', () => {
    render(<SelectionPanel />)

    expect(screen.getByTestId('shape-depth')).toHaveAttribute('step', '5')
    expect(screen.getByTestId('shape-tilt')).toHaveAttribute('step', '5')
    expect(screen.queryByTestId('shape-lean')).not.toBeInTheDocument()

    fireEvent.change(screen.getByTestId('shape-depth'), { target: { value: '-40' } })
    expect(screen.getByTestId('shape-depth-value')).toHaveTextContent('40 cm in')
    expect(screen.getByTestId('shape-depth')).toHaveAttribute('aria-valuetext', '40 cm in')

    fireEvent.change(screen.getByTestId('shape-tilt'), { target: { value: '15' } })
    expect(screen.getByTestId('shape-tilt-value')).toHaveTextContent('15 deg top out')
    fireEvent.change(screen.getByTestId('shape-tilt'), { target: { value: '-15' } })
    expect(screen.getByTestId('shape-tilt-value')).toHaveTextContent('15 deg top in')
  })

  it('leans the sides on one click, one undo step, and greys out a lean that would not fit', () => {
    const state = useWallStore.getState()
    state.beginShape(state.wall.faces.rootId)
    state.previewShape({ depth: -60, tilt: 0 })
    state.commitShape()
    const history = useWallStore.temporal.getState().pastStates.length
    render(<SelectionPanel />)
    expect(screen.getByTestId('shape-sides-0')).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByTestId('shape-sides-15'))

    const wall = useWallStore.getState().wall
    expect(wall.faces.byId[wall.faces.rootId].shape).toMatchObject({ depth: -60, lean: 15 })
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(history + 1)
    expect(screen.getByTestId('shape-sides-15')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('shape-sides-blocked')).not.toBeInTheDocument()
  })

  it('greys out a lean that would leave the front under 40 cm, and says why', () => {
    const wall = createDefaultWall()
    const root = wall.faces.byId[wall.faces.rootId]
    wall.faces.byId[root.id] = { ...root, outline: [[0, 0], [100, 0], [100, 500], [0, 500]], shape: { depth: -60, tilt: 0 } }
    useWallStore.getState().replaceWall({ ...wall, width: 100 })
    useWallStore.getState().selectFace(root.id)
    render(<SelectionPanel />)

    /* 60 cm in at 30 degrees takes 34.6 cm off each side of a 100 cm opening */
    expect(screen.getByTestId('shape-sides-30')).toBeDisabled()
    expect(screen.getByTestId('shape-sides-15')).not.toBeDisabled()
    expect(screen.getByTestId('shape-sides-blocked')).toHaveTextContent('Greyed-out leans would not fit this panel')
  })

  it('flattens all shape parameters while retaining side paint', () => {
    const sideColors = { side: '#123456' }
    expect(shapeFromControl({ depth: 50, lean: 15, tilt: 20, sideColors }, 'depth', 0))
      .toEqual({ depth: 0, tilt: 0, sideColors })
  })
})
