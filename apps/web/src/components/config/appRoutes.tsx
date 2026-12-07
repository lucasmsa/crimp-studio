import { createElement, lazy, Suspense, type ReactNode } from 'react'
import { NotFoundPage } from '@/pages/not-found'

/* Each page is its own chunk, so About and Scan never download three.js or the
   hold models, and the landing does not download the editor (performance audit 4).
   The 404 page stays in the main chunk: it is small and draws no 3D */
const pageLoaders = {
  '/': () => import('@/pages/landing').then((m) => ({ default: m.LandingPage })),
  '/about': () => import('@/pages/about').then((m) => ({ default: m.AboutPage })),
  '/editor': () => import('@/pages/editor').then((m) => ({ default: m.EditorPage })),
  '/scan': () => import('@/pages/scan').then((m) => ({ default: m.ScanPage })),
  '/problems': () => import('@/pages/problems').then((m) => ({ default: m.ProblemsPage })),
}

/**
 * Starts the current page's chunk as soon as the main chunk runs, rather than
 * after React first renders, so the two downloads overlap. The browser caches
 * the module, so the lazy component below resolves from the same fetch.
 */
export function prefetchPage(pathname: string) {
  pageLoaders[pathname as keyof typeof pageLoaders]?.()
}

const LandingPage = lazy(pageLoaders['/'])
const AboutPage = lazy(pageLoaders['/about'])
const EditorPage = lazy(pageLoaders['/editor'])
const ScanPage = lazy(pageLoaders['/scan'])
const ProblemsPage = lazy(pageLoaders['/problems'])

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
  { path: '/problems', element: <ProblemsPage />, titleKey: 'problems.title' },
  ...devRoutes,
  { path: '*', element: <NotFoundPage />, titleKey: 'notFound.pageTitle' },
]
