import { useRef, useState } from 'react'
import { useHistory } from '@/stores/wallHistory'
import { useWallStore } from '@/stores/wallStore'
import type { LibraryMode } from '../components/WallLibrary/config/libraryMode'
import { useWallPersistence } from './useWallPersistence'

/** File actions share one library dialog; opening it never changes the draft. */
export function useEditor() {
  const [library, setLibrary] = useState<LibraryMode | null>(null)
  const fileMenuRef = useRef<HTMLDetailsElement>(null)
  const history = useHistory()
  useWallPersistence()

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
