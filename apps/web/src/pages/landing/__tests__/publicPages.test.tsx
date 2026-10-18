import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import i18n from '@/i18n'
import { LandingPage } from '../index'
import { AboutPage } from '@/pages/about'
import { ScanPage } from '@/pages/scan'

vi.mock('@/components/three', () => ({
  Scene: () => <div data-testid="shoe-scene" />,
}))

function renderPublicPages(path = '/') {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/scan" element={<ScanPage />} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('Public studio pages', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
  })

  it('keeps the shoe and describes generation as upcoming on the landing page', () => {
    renderPublicPages()

    expect(screen.getByTestId('shoe-scene')).toBeInTheDocument()
    expect(screen.getByText(/soon generate them procedurally/)).toBeInTheDocument()
    expect(screen.queryByText('AI-powered route generation for any climbing wall.')).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Open Editor' }).every((link) => link.getAttribute('href') === '/editor')).toBe(true)
  })

  it('describes what the editor does today on the Studio card, not the project or the hero line again', () => {
    renderPublicPages()

    const card = screen.getByTestId('landing-studio-card')
    expect(within(card).getByText(/Cut panels with the blade/)).toBeInTheDocument()
    expect(within(card).queryByText('A personal project built by a climber, for climbers.')).not.toBeInTheDocument()
    expect(within(card).queryByText(/soon generate them procedurally/)).not.toBeInTheDocument()
  })

  it('carries no landing feature strings that promise generation', () => {
    for (const lng of ['en-US', 'pt-BR', 'es-MX']) {
      expect(i18n.exists('landing.features', { lng })).toBe(false)
    }
  })

  it('opens About from the landing CTA while retaining asset credits and the roadmap', () => {
    renderPublicPages()

    fireEvent.click(screen.getByRole('link', { name: 'Learn More' }))

    expect(screen.getByTestId('about-title')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Roadmap' })).toBeInTheDocument()
    expect(screen.getByText('Shape individual panels into prows and recesses')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Jérémy LAFAYE' })).toHaveAttribute('href', 'https://www.printables.com/@JeremyLAFAYE_2080610')
    expect(screen.getByRole('link', { name: 'BHToolset' })).toHaveAttribute('href', 'https://github.com/JeremSparte/BHToolset')
    expect(screen.getByRole('link', { name: 'EFX on Sketchfab' })).toHaveAttribute('href', 'https://sketchfab.com/evan4129')
  })

  it('opens the Scan teaser and provides navigation back home without an upload flow', () => {
    renderPublicPages()

    fireEvent.click(screen.getByTestId('landing-scan-sticker'))

    expect(screen.getByTestId('scan-badge')).toHaveTextContent('Coming soon')
    expect(screen.getByTestId('scan-back-link')).toHaveAttribute('href', '/editor')
    expect(document.querySelector('input[type="file"]')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Crimp Studio home' }))

    expect(screen.getByTestId('landing-title')).toBeInTheDocument()
  })

  it('marks Scan as coming soon alongside its description on About', () => {
    renderPublicPages('/about')

    const scan = within(screen.getByTestId('about-pillar-scan'))
    expect(scan.getByText('Coming soon')).toBeInTheDocument()
    expect(scan.getByRole('link', { name: 'Scan (soon)' })).toHaveAttribute('href', '/scan')
    expect(screen.getByTestId('theme-toggle')).toBeInTheDocument()
  })
})
