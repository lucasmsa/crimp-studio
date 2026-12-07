import { useRef, useState } from 'react'
import { useHistory } from '@/stores/wallHistory'
import { useWallStore } from '@/stores/wallStore'
import type { LibraryMode } from '../components/WallLibrary/config/libraryMode'
import { useWallPersistence } from '@/hooks/useWallPersistence'
import { usePreloadModels } from './usePreloadModels'
import { getMountPreloadPaths } from '../components/WallCanvas3D/utils/holdModels'

const MOUNT_MODELS = getMountPreloadPaths()

/** File actions share one library dialog; opening it never changes the draft. */
export function useEditor() {
  const [library, setLibrary] = useState<LibraryMode | null>(null)
  const fileMenuRef = useRef<HTMLDetailsElement>(null)
  const history = useHistory()
  useWallPersistence()
  usePreloadModels(MOUNT_MODELS)

  const openLibrary = (mode: LibraryMode) => {
    if (fileMenuRef.current) fileMenuRef.current.open = false
    setLibrary(mode)
  }

  return {
    ...history,
    library,
    fileMenuRef,
    openNew: () => openLibrary('new'),
    openLoad: () => openLibrary('load'),
    openSave: () => openLibrary('save'),
    closeLibrary: () => setLibrary(null),
    resetView: () => useWallStore.getState().requestCamera('frameWall'),
  }
}
