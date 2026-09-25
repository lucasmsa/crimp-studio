export type Locale = 'en-US' | 'pt-BR' | 'es-MX'

/* One translation per language, so every regional variant reads the one we have */
const LOCALE_BY_LANGUAGE: Record<string, Locale> = {
  en: 'en-US',
  pt: 'pt-BR',
  es: 'es-MX',
}

/** The supported locale for a browser language, or the first match in a list of them */
export function resolveLocale(languages: string | readonly string[]): Locale {
  const list = typeof languages === 'string' ? [languages] : languages
  for (const language of list) {
    const locale = LOCALE_BY_LANGUAGE[language.split('-')[0].toLowerCase()]
    if (locale) return locale
  }
  return 'en-US'
}
