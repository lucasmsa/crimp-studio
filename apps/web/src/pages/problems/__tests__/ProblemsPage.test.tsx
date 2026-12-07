import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { faceMount } from '@crimp-studio/wall-geometry'
import { generate, type HoldType } from '@crimp-studio/route-gen'
import i18n from '@/i18n'
import { createDefaultWall, useWallStore, type Hold } from '@/stores/wallStore'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'
import { ProblemsPage } from '..'
import { generateInWorker } from '../utils/generateInWorker'

/* WebGL and Worker are browser services jsdom lacks; the wall reports what it was asked to show */
vi.mock('../components/ProblemWall3D', () => ({
  default: ({ shown }: { shown: { name: string; holds: unknown[] } | null }) => (
    <div data-testid="problem-wall" data-shown={shown?.name ?? ''} data-holds={shown?.holds.length ?? 0} />
  ),
}))
vi.mock('../utils/generateInWorker', () => ({
  generateInWorker: vi.fn((request) => Promise.resolve(generate(request))),
}))

const nut = (k: number) => (k + 0.5) * TNUT_PITCH_CM
const TYPES: HoldType[] = ['jug', 'crimp', 'sloper', 'pinch', 'pocket']

function boardWall() {
  const wall = createDefaultWall()
  const holds: Hold[] = []
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 8; col++) {
      holds.push({ id: `h${row}-${col}`, type: TYPES[(row + col) % 5], mount: faceMount(wall.faces.rootId), u: nut(1 + col * 3 + (row % 2)), v: nut(1 + row * 3), size: 10 })
    }
  }
  return { ...wall, holds }
}

const renderPage = () => render(<MemoryRouter><ProblemsPage /></MemoryRouter>)
const setOne = async () => {
  fireEvent.click(screen.getByTestId('set-problem-button'))
  await waitFor(() => expect(screen.getByTestId('problem-card')).toHaveAttribute('data-state', 'shown'))
}

beforeEach(async () => {
  localStorage.clear()
  await i18n.changeLanguage('en-US')
  useWallStore.getState().replaceWall(boardWall())
})

afterEach(cleanup)

describe('ProblemsPage', () => {
  it('opens on the wall with a grade to pick and says what Set a problem does', async () => {
    renderPage()
    await screen.findByTestId('problem-wall')

    expect(screen.getByTestId('grade-target')).toHaveTextContent('V4')
    expect(screen.getByTestId('problem-card')).toHaveTextContent(i18n.t('problems.card.empty'))
    expect(screen.getByTestId('problem-wall')).toHaveAttribute('data-shown', '')
  })

  it('sets one problem, lights it on the wall and says where its crux is, with no decimals', async () => {
    renderPage()

    await setOne()

    const card = screen.getByTestId('problem-card')
    expect(screen.getByTestId('problem-name')).toHaveTextContent('Red')
    expect(screen.getByTestId('problem-grade').textContent).toMatch(/^V\d+$/)
    expect(screen.getByTestId('problem-crux')).toHaveTextContent(/^The crux is .+ It is marked on the wall\.$/)
    expect(card.textContent).not.toMatch(/\d\.\d/)
    expect(screen.getByTestId('problem-wall')).toHaveAttribute('data-shown', 'Red')
  })

  it('keeps a problem, lists it behind Your problems, and removes it from there', async () => {
    renderPage()
    await setOne()

    fireEvent.click(screen.getByTestId('keep-problem'))

    expect(screen.getByTestId('keep-problem')).toHaveTextContent(i18n.t('problems.card.kept'))
    expect(screen.getByTestId('keep-problem')).toBeDisabled()
    fireEvent.click(screen.getByTestId('open-mine'))
    const list = screen.getByTestId('your-problems')
    const [kept] = useWallStore.getState().wall.problems
    expect(within(list).getByRole('button', { name: i18n.t('problems.mine.show', { name: 'Red' }) })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(within(list).getByTestId(`remove-${kept.id}`))

    expect(useWallStore.getState().wall.problems).toHaveLength(0)
    expect(within(list).getByText(i18n.t('problems.mine.empty'))).toBeInTheDocument()
  })

  it('shows a kept problem again from the list and puts the list away', async () => {
    renderPage()
    await setOne()
    fireEvent.click(screen.getByTestId('keep-problem'))
    fireEvent.click(screen.getByTestId('try-another'))
    await waitFor(() => expect(screen.getByTestId('problem-name')).toHaveTextContent('Orange'))
    const [kept] = useWallStore.getState().wall.problems

    fireEvent.click(screen.getByTestId('open-mine'))
    fireEvent.click(screen.getByTestId(`kept-${kept.id}`))

    expect(screen.queryByTestId('your-problems')).not.toBeInTheDocument()
    expect(screen.getByTestId('problem-name')).toHaveTextContent('Red')
    expect(screen.getByTestId('problem-wall')).toHaveAttribute('data-shown', 'Red')
  })

  it('picks a style beside the grade and says how many new holds a problem adds', async () => {
    useWallStore.getState().replaceWall(createDefaultWall())
    renderPage()

    fireEvent.click(screen.getByTestId('style-slopers'))
    await setOne()

    expect(screen.getByTestId('style-slopers')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('style-random')).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByTestId('problem-new-holds')).toHaveTextContent(/^\d+ new holds, see-through until you keep it\.$/)
  })

  it('opens how the grade works, with the weights to move and a way back', async () => {
    renderPage()
    await setOne()

    fireEvent.click(screen.getByTestId('open-how'))
    const sheet = screen.getByTestId('grade-how')
    expect(within(sheet).getByText(i18n.t('problems.how.model'))).toBeInTheDocument()
    expect(within(sheet).getByTestId('reset-weights')).toBeDisabled()

    fireEvent.change(within(sheet).getByTestId('weight-reach'), { target: { value: '0' } })

    expect(within(sheet).getByTestId('reset-weights')).toBeEnabled()
    fireEvent.click(within(sheet).getByTestId('reset-weights'))
    expect(within(sheet).getByTestId('weight-reach')).toHaveValue('6')
  })

  it('does not flash Setting when the answer comes back quickly', async () => {
    renderPage()
    const seen: string[] = []
    const card = screen.getByTestId('problem-card')
    const watch = new MutationObserver(() => seen.push(card.getAttribute('data-state') ?? ''))
    watch.observe(card, { attributes: true })

    fireEvent.click(screen.getByTestId('set-problem-button'))
    await waitFor(() => expect(card).toHaveAttribute('data-state', 'shown'))
    watch.disconnect()

    expect(seen).not.toContain('setting')
    expect(screen.getByTestId('set-problem-button')).toHaveTextContent(i18n.t('problems.set.action'))
  })

  it('offers the grades the wall can set when it cannot set the one asked', async () => {
    vi.mocked(generateInWorker).mockResolvedValueOnce({ ok: false, nearest: [9], reason: 'No problem near V10' })
    renderPage()
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByTestId('grade-harder'))

    fireEvent.click(screen.getByTestId('set-problem-button'))

    await waitFor(() => expect(screen.getByTestId('problem-card')).toHaveAttribute('data-state', 'refused'))
    expect(screen.getByTestId('problem-card')).toHaveTextContent(i18n.t('problems.refused.title', { grade: 'V10' }))
    expect(screen.getByTestId('nearest-9')).toHaveTextContent('V9')
  })
})
