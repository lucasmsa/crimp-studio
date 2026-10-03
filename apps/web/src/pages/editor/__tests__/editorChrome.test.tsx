import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import '@/i18n'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { ToolRail } from '../components/ToolRail'
import { SelectionPanel } from '../components/SelectionPanel'
import { undo as undoWall, redo as redoWall } from '@/stores/wallHistory'
import { HOLD_SWATCHES } from '../config/holdSwatches'
import { holdSelectionAppearance } from '../components/SelectionPanel/utils/holdSelection'

describe('editor chrome controls', () => {
  beforeEach(() => {
    localStorage.clear()
    useWallStore.getState().replaceWall(createDefaultWall())
    useWallStore.getState().setEditorMode('holds')
  })
  afterEach(cleanup)

  it('opens phone options independently of the saved desktop collapse preference', () => {
    localStorage.setItem('crimp.editor.railCollapsed', 'true')
    render(<ToolRail />)
    const toggle = screen.getByTestId('mobile-rail-toggle')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('placement-options')).toBeInTheDocument()
    expect(screen.getByTestId('tool-rail')).toHaveAttribute('data-collapsed', 'true')
    expect(localStorage.getItem('crimp.editor.railCollapsed')).toBe('true')

    fireEvent.click(screen.getByTestId('tool-blade'))
    expect(useWallStore.getState().editorMode).toBe('blade')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('tool-blade')).toHaveAttribute('aria-pressed', 'true')
  })

  it('retains desktop collapse and clear-holds actions', () => {
    const state = useWallStore.getState()
    state.addHold(state.wall.faces.rootId, 100, 100)
    render(<ToolRail />)

    fireEvent.click(screen.getByTestId('clear-holds'))
    expect(useWallStore.getState().wall.holds).toHaveLength(0)
    fireEvent.click(screen.getByTestId('rail-toggle'))
    expect(localStorage.getItem('crimp.editor.railCollapsed')).toBe('true')
  })

  it('dismisses panel and hold controls without deleting their geometry', () => {
    const state = useWallStore.getState()
    state.selectFace(state.wall.faces.rootId)
    render(<SelectionPanel />)
    expect(screen.getByTestId('panel-popover')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('close-selection'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useWallStore.getState().wall.faces.byId[state.wall.faces.rootId]).toBeDefined()

    act(() => {
      useWallStore.getState().addHold(state.wall.faces.rootId, 100, 100)
      useWallStore.getState().selectHold(useWallStore.getState().wall.holds[0].id)
    })
    expect(screen.getByTestId('hold-popover')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('close-selection'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
    expect(useWallStore.getState().wall.holds).toHaveLength(1)
  })

  it('offers the Select tool and explains its gesture in phone options', () => {
    render(<ToolRail />)

    fireEvent.click(screen.getByTestId('tool-select'))
    fireEvent.click(screen.getByTestId('mobile-rail-toggle'))

    expect(useWallStore.getState().editorMode).toBe('select')
    expect(screen.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('select-tool-hint')).toHaveTextContent('Drag a box to select visible holds, or Shift-drag from Place Holds.')
    expect(screen.queryByTestId('placement-options')).not.toBeInTheDocument()
  })

  it('edits a selected group from the rail in Select: one type click unifies it, then models apply to all', () => {
    const state = useWallStore.getState()
    state.setSelectedHoldType('crimp')
    state.addHold(state.wall.faces.rootId, 80, 120)
    state.setSelectedHoldType('pinch')
    state.addHold(state.wall.faces.rootId, 300, 380)
    state.setEditorMode('select')
    state.selectHolds(useWallStore.getState().wall.holds.map((hold) => hold.id))
    useWallStore.temporal.getState().clear()
    render(<ToolRail />)

    expect(screen.getByTestId('mixed-hold-types')).toBeInTheDocument()
    expect(screen.queryByTestId('place-variant-random')).not.toBeInTheDocument()
    expect(screen.getByTestId('tool-rail').querySelector('[data-testid^="place-hold-type-"][aria-pressed="true"]')).toBeNull()

    fireEvent.click(screen.getByTestId('place-hold-type-jug'))

    expect(useWallStore.getState().wall.holds.map((hold) => hold.type)).toEqual(['jug', 'jug'])
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
    expect(screen.getByTestId('place-hold-type-jug')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('mixed-hold-types')).not.toBeInTheDocument()

    const model = screen.getAllByTestId(/^place-variant-(?!random)/)
      .find((button) => button.getAttribute('aria-pressed') !== 'true')!
    fireEvent.click(model)

    const variant = model.getAttribute('data-testid')!.replace('place-variant-', '')
    expect(useWallStore.getState().wall.holds.map((hold) => hold.variant)).toEqual([variant, variant])
    expect(model).toHaveAttribute('aria-pressed', 'true')
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(2)
  })

  it('paints a mixed selection together and restores both colors on undo', () => {
    const state = useWallStore.getState()
    state.addHold(state.wall.faces.rootId, 100, 150)
    state.addHold(state.wall.faces.rootId, 250, 350)
    state.addHold(state.wall.faces.rootId, 350, 100)
    const holds = useWallStore.getState().wall.holds
    state.setHoldColor(holds[0].id, '#ffffff')
    state.setEditorMode('select')
    state.selectHolds(holds.slice(0, 2).map((hold) => hold.id))
    const before = useWallStore.getState().wall
    useWallStore.temporal.getState().clear()
    render(<SelectionPanel />)

    expect(screen.getByTestId('selected-hold-count')).toHaveTextContent('2 holds selected')
    expect(screen.getByTestId('hold-look-summary')).toHaveTextContent('Mixed colors')
    expect(screen.getByTestId('hold-rotate')).toBeEnabled()
    expect(screen.queryByTestId('hold-look-options')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('hold-look-toggle'))
    expect(screen.getByTestId('hold-look-swatches').querySelector('[aria-pressed="true"]')).toBeNull()

    fireEvent.click(screen.getByTestId('hold-look-swatches-blue'))

    const blue = HOLD_SWATCHES.find((swatch) => swatch.key === 'blue')!.hex
    expect(useWallStore.getState().wall.holds.slice(0, 2).every((hold) => hold.color === blue)).toBe(true)
    expect(useWallStore.getState().wall.holds[2]).toEqual(before.holds[2])
    expect(screen.getByTestId('hold-look-summary')).toHaveTextContent('Blue')
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)

    act(() => undoWall())
    expect(useWallStore.getState().wall).toEqual(before)
    expect(screen.getByTestId('hold-look-summary')).toHaveTextContent('Mixed colors')
    act(() => redoWall())
    expect(screen.getByTestId('hold-look-swatches-blue')).toHaveAttribute('aria-pressed', 'true')
  })

  it('picks up the rest of a problem from one of its holds, and hides the action for mixed colours', () => {
    const state = useWallStore.getState()
    state.addHold(state.wall.faces.rootId, 100, 150)
    state.addHold(state.wall.faces.rootId, 250, 350)
    state.addHold(state.wall.faces.rootId, 350, 100)
    const holds = useWallStore.getState().wall.holds
    state.setHoldsColor([holds[0].id, holds[2].id], '#1E88E5')
    state.selectHold(holds[0].id)
    render(<SelectionPanel />)

    fireEvent.click(screen.getByTestId('hold-select-same-color'))

    expect(useWallStore.getState().selectedHoldIds).toEqual([holds[0].id, holds[2].id])
    act(() => useWallStore.getState().selectHolds(holds.map((hold) => hold.id)))
    expect(screen.queryByTestId('hold-select-same-color')).not.toBeInTheDocument()
  })

  it('paints every panel the selected panel colour as one undo step', () => {
    const state = useWallStore.getState()
    state.beginSeam('blade', state.wall.faces.rootId, [100, 250])
    useWallStore.getState().aimSeam([150, 250])
    useWallStore.getState().releaseSeam()
    expect(Object.keys(useWallStore.getState().wall.faces.byId)).toHaveLength(2)
    state.selectFace(state.wall.faces.rootId)
    render(<SelectionPanel />)
    fireEvent.click(screen.getByTestId('panel-swatches-slate'))
    useWallStore.temporal.getState().clear()

    fireEvent.click(screen.getByTestId('panel-paint-all'))

    const { faces } = useWallStore.getState().wall
    const color = faces.byId[faces.rootId].color
    expect(Object.values(faces.byId).every((face) => face.color === color)).toBe(true)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
  })

  it('turns the camera toward a panel after a bend preset', () => {
    const state = useWallStore.getState()
    state.beginSeam('blade', state.wall.faces.rootId, [150, 250])
    useWallStore.getState().aimSeam([200, 250])
    useWallStore.getState().releaseSeam()
    useWallStore.setState({ cameraRequest: null })
    render(<SelectionPanel />)
    const preset = screen.getAllByTestId(/^face-angle-/).find((button) => button.tagName === 'BUTTON' && !button.hasAttribute('disabled') && button.getAttribute('aria-pressed') !== 'true' && !/(decrease|increase)/.test(button.dataset.testid ?? ''))!

    fireEvent.click(preset)

    expect(useWallStore.getState().cameraRequest?.kind).toBe('aimAtPanel')
  })

  it('deletes a group with one undo and dismisses selection without editing', () => {
    const state = useWallStore.getState()
    state.addHold(state.wall.faces.rootId, 100, 150)
    state.addHold(state.wall.faces.rootId, 250, 350)
    const before = useWallStore.getState().wall
    state.setEditorMode('select')
    state.selectHolds(before.holds.map((hold) => hold.id))
    useWallStore.temporal.getState().clear()
    render(<SelectionPanel />)

    fireEvent.click(screen.getByTestId('hold-delete'))

    expect(useWallStore.getState().wall.holds).toHaveLength(0)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    act(() => undoWall())
    expect(useWallStore.getState().wall).toEqual(before)
    expect(screen.getByTestId('selected-hold-count')).toHaveTextContent('2 holds selected')
    fireEvent.click(screen.getByTestId('close-selection'))
    expect(useWallStore.getState().wall).toEqual(before)
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
  })

  it('summarizes empty and matching explicit/default hold colors', () => {
    const state = useWallStore.getState()
    state.addHold(state.wall.faces.rootId, 100, 150)
    const hold = useWallStore.getState().wall.holds[0]
    const single = holdSelectionAppearance([hold])

    expect(holdSelectionAppearance([])).toEqual({ color: undefined, mixed: false, single: undefined })
    expect(single.single).toBe(hold)
    expect(holdSelectionAppearance([hold, { ...hold, id: 'matching', color: single.color!.toLowerCase() }])).toEqual({ color: single.color, mixed: false, single: undefined })
  })
})
