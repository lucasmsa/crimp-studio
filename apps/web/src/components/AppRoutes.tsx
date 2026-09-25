import type { ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import { usePageTitle } from '@/hooks/usePageTitle'
import { appRoutes } from './config/appRoutes'

function TitledPage({ titleKey, children }: { titleKey?: string; children: ReactNode }) {
  usePageTitle(titleKey)
  return children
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
