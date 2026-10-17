import { lazy } from 'react'

/* Each moment is its own chunk: the Rive runtime and the moment hooks load on
   the first moment that appears, never with the page (ADR-016) */
export const LoadingMoment = lazy(() => import('./moments/LoadingMoment'))
export const EmptyLibraryMoment = lazy(() => import('./moments/EmptyLibraryMoment'))
