import { createElement, lazy, Suspense, type ReactNode } from 'react'
import { LandingPage } from '@/pages/landing'
import { AboutPage } from '@/pages/about'
import { EditorPage } from '@/pages/editor'
import { ScanPage } from '@/pages/scan'
import { NotFoundPage } from '@/pages/not-found'

interface AppRoute {
  path: string
  element: ReactNode
  /** What the browser tab says before the app name; the landing page is the app name alone */
  titleKey?: string
}

/* Development only. The constant condition lets the production build drop the
   import, so the studio is never shipped */
const devRoutes: AppRoute[] = import.meta.env.DEV
  ? [{ path: '/__thumbs', element: createElement(Suspense, null, createElement(lazy(() => import('@/pages/thumb-studio')))) }]
  : []

export const appRoutes: AppRoute[] = [
  { path: '/', element: <LandingPage /> },
  { path: '/about', element: <AboutPage />, titleKey: 'about.title' },
  { path: '/editor', element: <EditorPage />, titleKey: 'editor.title' },
  { path: '/scan', element: <ScanPage />, titleKey: 'scan.title' },
  ...devRoutes,
  { path: '*', element: <NotFoundPage />, titleKey: 'notFound.pageTitle' },
]
