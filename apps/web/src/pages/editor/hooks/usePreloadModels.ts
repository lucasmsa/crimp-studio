import { useEffect } from 'react'
import { useGLTF } from '@react-three/drei'

/**
 * Starts fetching hold models once the component that needs them mounts, so a
 * model is in drei's cache before a hold asks for it and never suspends into an
 * empty gap. `null` fetches nothing. Fetching twice is free: drei caches by path.
 */
export function usePreloadModels(paths: readonly string[] | null) {
  useEffect(() => {
    paths?.forEach((path) => useGLTF.preload(path))
  }, [paths])
}
