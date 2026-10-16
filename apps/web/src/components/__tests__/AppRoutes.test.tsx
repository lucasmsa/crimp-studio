import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import i18n from '@/i18n'
import { AppRoutes } from '@/components/AppRoutes'

vi.mock('@/components/three', () => ({
  Scene: () => <div data-testid="shoe-scene" />,
}))
vi.mock('@/pages/editor', () => ({
  EditorPage: () => <div data-testid="editor-page" />,
}))

function renderAt(path: string) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('AppRoutes', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
  })

  it.each([
    ['/', 'Crimp Studio'],
    ['/editor', 'Wall Editor | Crimp Studio'],
    ['/about', 'About | Crimp Studio'],
    ['/scan', 'Scan | Crimp Studio'],
  ])('titles %s as %s', (path, title) => {
    renderAt(path)

    expect(document.title).toBe(title)
  })

  it('shows a page for an unknown route, with a way home', async () => {
    renderAt('/nope')

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Off route')
    expect(screen.getByRole('link', { name: 'Back to Home' })).toHaveAttribute('href', '/')
    expect(document.title).toBe('Page not found | Crimp Studio')
  })

  it('retitles the page when the language changes', async () => {
    renderAt('/about')

    await act(() => i18n.changeLanguage('pt-BR'))

    expect(document.title).toBe('Sobre | Crimp Studio')
    expect(document.documentElement.lang).toBe('pt-BR')
  })
})
