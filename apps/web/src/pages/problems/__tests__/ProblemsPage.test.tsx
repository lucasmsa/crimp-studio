import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { faceMount } from '@crimp-studio/wall-geometry'
import { generateSolved, type HoldType } from '@crimp-studio/route-gen'
import i18n from '@/i18n'
import { createDefaultWall, useWallStore, type Hold } from '@/stores/wallStore'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'
import { ProblemsPage } from '..'
import { cancelGeneration, generateInWorker } from '../utils/generateInWorker'

/* WebGL and Worker are browser services jsdom lacks; the wall reports what it was asked to show */
vi.mock('../components/ProblemWall3D', () => ({
  default: ({ shown }: { shown: { name: string; holds: unknown[] } | null }) => (
    <div data-testid="problem-wall" data-shown={shown?.name ?? ''} data-holds={shown?.holds.length ?? 0} />
  ),
}))
vi.mock('../utils/generateInWorker', () => ({
  generateInWorker: vi.fn((request) => Promise.resolve(generateSolved(request, { poolExpansions: 3000 }))),
  cancelGeneration: vi.fn(),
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
  await waitFor(() => expect(screen.getByTestId('problem-card')).toHaveAttribute('data-state', 'shown'), { timeout: SOLVE_MS })
}

/* The generator really runs here, on the main thread, and a busy machine needs longer than waitFor's one second */
const SOLVE_MS = 15_000

/** Repeatable randomness: a problem's seed comes from Math.random, and some seeds solve far slower than others */
function seedRandom() {
  let state = 1
  vi.spyOn(Math, 'random').mockImplementation(() => (state = (state * 48271) % 2147483647) / 2147483647)
}

beforeEach(async () => {
  seedRandom()
  localStorage.clear()
  await i18n.changeLanguage('en-US')
  useWallStore.getState().replaceWall(boardWall())
})

afterEach(cleanup)

describe('ProblemsPage', { timeout: 2 * SOLVE_MS }, () => {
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
    await waitFor(() => expect(screen.getByTestId('problem-name')).toHaveTextContent('Orange'), { timeout: SOLVE_MS })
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

  it('opens how the grade works: the hardest move, and that it is an estimate', async () => {
    renderPage()
    await setOne()

    fireEvent.click(screen.getByTestId('open-how'))

    const sheet = screen.getByTestId('grade-how')
    expect(sheet).toHaveTextContent(i18n.t('problems.how.crux'))
    expect(sheet).toHaveTextContent(i18n.t('problems.how.limits'))
    expect(within(sheet).queryByRole('slider')).not.toBeInTheDocument()
    expect(within(sheet).getByTestId('grade-settings')).toHaveTextContent(`${i18n.t('problems.how.setting.footShare')}42%`)
  })

  it('does not flash Setting when the answer comes back quickly', async () => {
    renderPage()
    const seen: string[] = []
    const card = screen.getByTestId('problem-card')
    const watch = new MutationObserver(() => seen.push(card.getAttribute('data-state') ?? ''))
    watch.observe(card, { attributes: true })

    fireEvent.click(screen.getByTestId('set-problem-button'))
    await waitFor(() => expect(card).toHaveAttribute('data-state', 'shown'), { timeout: SOLVE_MS })
    watch.disconnect()

    expect(seen).not.toContain('setting')
    expect(screen.getByTestId('set-problem-button')).toHaveTextContent(i18n.t('problems.set.action'))
  })

  it('says why the wall cannot set the problem', async () => {
    vi.mocked(generateInWorker).mockResolvedValueOnce({ ok: false, code: 'no-start', reason: '', expansions: 0 })
    renderPage()

    fireEvent.click(screen.getByTestId('set-problem-button'))

    await waitFor(() => expect(screen.getByTestId('problem-card')).toHaveAttribute('data-state', 'refused'))
    expect(screen.getByTestId('refused-reason')).toHaveTextContent(i18n.t('problems.refused.codes.no-start'))
  })

  it('switches to Random and sets again when no line is in the style', async () => {
    vi.mocked(generateInWorker).mockResolvedValueOnce({ ok: false, code: 'no-style', reason: '', expansions: 0 })
    renderPage()
    fireEvent.click(screen.getByTestId('style-slopers'))
    fireEvent.click(screen.getByTestId('set-problem-button'))
    await screen.findByTestId('try-random')

    fireEvent.click(screen.getByTestId('try-random'))

    await waitFor(() => expect(screen.getByTestId('problem-card')).toHaveAttribute('data-state', 'shown'), { timeout: SOLVE_MS })
    expect(vi.mocked(generateInWorker).mock.lastCall![0].style).toBe('random')
  })

  it('shows progress on a slow run, and Cancel leaves the problem that was there', async () => {
    renderPage()
    await setOne()
    vi.mocked(generateInWorker).mockImplementationOnce((_request, onProgress) => {
      onProgress(0.4)
      return new Promise(() => {})
    })

    fireEvent.click(screen.getByTestId('set-problem-button'))
    const bar = await screen.findByRole('progressbar')
    expect(bar).toHaveAttribute('aria-valuenow', '40')
    fireEvent.click(screen.getByTestId('cancel-run'))

    expect(cancelGeneration).toHaveBeenCalled()
    expect(screen.getByTestId('problem-name')).toHaveTextContent('Red')
    expect(screen.getByTestId('set-problem-button')).toBeEnabled()
  })

  it('says when the grade is off target and the problem is short', async () => {
    vi.mocked(generateInWorker).mockImplementationOnce((request) => {
      const result = generateSolved(request, { poolExpansions: 3000 })
      if (!result.ok) return Promise.resolve(result)
      const candidate = result.candidates[0]
      const holds = candidate.holds.filter((hold) => hold.role === 'start' || hold.role === 'top')
      return Promise.resolve({ ...result, candidates: [{ ...candidate, holds, grade: 8, offTarget: true }] })
    })
    renderPage()

    await setOne()

    expect(screen.getByTestId('problem-off-target')).toHaveTextContent(i18n.t('problems.card.offTarget', { asked: 'V4', grade: 'V8' }))
    expect(screen.getByTestId('problem-short')).toBeInTheDocument()
  })

  it('turns off Power on a vertical wall and says why', async () => {
    renderPage()

    expect(screen.getByTestId('style-power')).toBeDisabled()
    expect(screen.getByTestId('style-reason-power')).toHaveTextContent(i18n.t('problems.refused.codes.no-overhang'))
    expect(screen.getByTestId('style-technical')).toBeEnabled()
  })
})
