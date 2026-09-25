import { describe, expect, it } from 'vitest'
import { resolveLocale } from '../resolveLocale'

describe('resolveLocale', () => {
  it.each([
    ['es-MX', 'es-MX'],
    ['es-ES', 'es-MX'],
    ['es-AR', 'es-MX'],
    ['es', 'es-MX'],
    ['pt-BR', 'pt-BR'],
    ['pt-PT', 'pt-BR'],
    ['pt', 'pt-BR'],
    ['en-GB', 'en-US'],
    ['fr-FR', 'en-US'],
    ['', 'en-US'],
  ])('maps %s to %s', (language, expected) => {
    expect(resolveLocale(language)).toBe(expected)
  })

  it('takes the first supported language from the browser list', () => {
    expect(resolveLocale(['fr-FR', 'pt-PT', 'en-US'])).toBe('pt-BR')
  })
})
