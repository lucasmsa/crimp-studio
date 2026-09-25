import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { EditorPage } from '..'
import { LIBRARY_COPY } from '../components/WallLibrary/config/libraryMode'

// WebGL is the external boundary; header, library, history and storage stay real.
vi.mock('../components/WallCanvas3D', () => ({ WallCanvas3D: () => <div data-testid="canvas" /> }))

describe('editor header actions', () => {
  beforeEach(() => {
    localStorage.clear()
    useWallStore.getState().replaceWall(createDefaultWall())
  })
  afterEach(cleanup)

  it.each(['new', 'load', 'save'] as const)('opens the %s library from the header', async (mode) => {
    render(<MemoryRouter><EditorPage /></MemoryRouter>)
    await act(async () => {})
    const draft = useWallStore.getState().wall

    await act(async () => fireEvent.click(screen.getByTestId(`open-${mode}`)))

    expect(within(screen.getByTestId('wall-library')).getByText(i18n.t(LIBRARY_COPY[mode].titleKey))).toBeInTheDocument()
    expect(useWallStore.getState().wall).toBe(draft)
  })

  it('offers only implemented header actions and reuses the shared theme control', async () => {
    render(<MemoryRouter><EditorPage /></MemoryRouter>)
    await act(async () => {})

    expect(screen.queryByRole('button', { name: i18n.t('editor.actions.generate') })).not.toBeInTheDocument()
    expect(screen.getByTestId('app-header')).toBeInTheDocument()
    expect(screen.getAllByTestId('theme-toggle')).toHaveLength(1)
    expect(screen.getByTestId('undo')).toHaveAccessibleName(i18n.t('editor.actions.undo'))
    expect(screen.getByTestId('redo')).toHaveAccessibleName(i18n.t('editor.actions.redo'))
  })

  it('asks the camera to frame the whole wall from the header', async () => {
    render(<MemoryRouter><EditorPage /></MemoryRouter>)
    await act(async () => {})

    fireEvent.click(screen.getByTestId('reset-view'))

    expect(screen.getByTestId('reset-view')).toHaveAccessibleName(i18n.t('editor.actions.resetView'))
    expect(useWallStore.getState().cameraRequest?.kind).toBe('frameWall')
  })

  it.each(['new', 'load'] as const)('closes the native file menu when selecting %s', async (mode) => {
    render(<MemoryRouter><EditorPage /></MemoryRouter>)
    await act(async () => {})
    const menu = screen.getByTestId('file-menu')
    expect(menu).not.toHaveAttribute('open')
    fireEvent.click(screen.getByTestId('file-menu-toggle'))
    expect(menu).toHaveAttribute('open')

    await act(async () => fireEvent.click(screen.getByTestId(`mobile-${mode}`)))

    expect(menu).not.toHaveAttribute('open')
    expect(within(screen.getByTestId('wall-library')).getByText(i18n.t(LIBRARY_COPY[mode].titleKey))).toBeInTheDocument()
  })
})
