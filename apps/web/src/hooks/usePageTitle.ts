import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

/** Names the browser tab after the page, in the language on screen */
export function usePageTitle(titleKey?: string) {
  const { t, i18n } = useTranslation()
  const appName = t('common.appName')
  const page = titleKey ? t(titleKey) : null

  useEffect(() => {
    document.title = page ? `${page} | ${appName}` : appName
    document.documentElement.lang = i18n.language
  }, [page, appName, i18n.language])
}
