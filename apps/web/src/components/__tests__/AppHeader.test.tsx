import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import i18n from '@/i18n'
import { useThemeStore } from '@/stores/theme'
import { AppHeader } from '../AppHeader'

function renderHeader() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/about']}>
        <AppHeader />
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('AppHeader', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
    useThemeStore.getState().setTheme('light')
  })

  it('connects the public pages and updates the active destination', () => {
    renderHeader()

    expect(screen.getByRole('link', { name: 'Crimp Studio home' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Studio' })).toHaveAttribute('href', '/editor')
    fireEvent.click(screen.getByRole('link', { name: 'Scan' }))

    expect(screen.getByRole('link', { name: 'Scan' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'About' })).not.toHaveAttribute('aria-current')
  })

  it('keeps the theme control available alongside navigation', () => {
    renderHeader()

    fireEvent.click(screen.getByRole('button', { name: 'Theme: light' }))

    expect(useThemeStore.getState().theme).toBe('dark')
    expect(screen.getByRole('button', { name: 'Theme: dark' })).toBeInTheDocument()
  })

  it.each([
    ['pt-BR', 'Navegação principal', 'Início do Crimp Studio', 'Sobre'],
    ['es-MX', 'Navegación principal', 'Inicio de Crimp Studio', 'Acerca'],
  ])('localizes navigation in %s', async (language, navigation, home, about) => {
    await i18n.changeLanguage(language)

    renderHeader()

    expect(screen.getByRole('navigation', { name: navigation })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: home })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: about })).toHaveAttribute('href', '/about')
  })
})
