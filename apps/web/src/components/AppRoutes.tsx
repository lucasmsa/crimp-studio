import { Suspense, type ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import { usePageTitle } from '@/hooks/usePageTitle'
import { AppHeader } from './AppHeader'
import { appRoutes } from './config/appRoutes'

/**
 * Titles the tab right away; the page itself may still be loading its chunk.
 * Every page opens with the shared header, so the header is what paints first
 * while the chunk arrives, and the page replaces it in the same place.
 */
function TitledPage({ titleKey, children }: { titleKey?: string; children: ReactNode }) {
  usePageTitle(titleKey)
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background"><AppHeader /></div>}>
      {children}
    </Suspense>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      {appRoutes.map((route) => (
        <Route
          key={route.path}
          path={route.path}
          element={<TitledPage titleKey={route.titleKey}>{route.element}</TitledPage>}
        />
      ))}
    </Routes>
  )
}
