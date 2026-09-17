import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import '@/i18n'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { ToolRail } from '../components/ToolRail'
import { SelectionPanel } from '../components/SelectionPanel'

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
    expect(useWallStore.getState().selectedHoldId).toBeNull()
    expect(useWallStore.getState().wall.holds).toHaveLength(1)
  })
})
