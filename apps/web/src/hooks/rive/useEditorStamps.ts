import { useEffect, useState } from 'react'
import { useWallLibraryStore } from '@/stores/wallLibrary'
import { useWallStore } from '@/stores/wallStore'
import { STAMP_VISIBLE_MS, type StampKind } from '@/lib/rive/moments'

export interface EditorStamp {
  kind: StampKind
  /** Changes on every event, so the moment remounts and plays again */
  id: number
}

/**
 * The stamp to show right now: "saved" once a library write has landed in
 * storage, "cut" once a blade cut has committed. Only changes after mount count,
 * and each stamp clears itself after it has played.
 */
export function useEditorStamps(): EditorStamp | null {
  const [stamp, setStamp] = useState<EditorStamp | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const show = (next: EditorStamp) => {
      clearTimeout(timer)
      setStamp(next)
      timer = setTimeout(() => setStamp(null), STAMP_VISIBLE_MS)
    }

    const offSave = useWallLibraryStore.subscribe((state, previous) => {
      if (state.lastWrite !== null && state.lastWrite !== previous.lastWrite) show({ kind: 'saved', id: state.lastWrite })
    })
    const offCut = useWallStore.subscribe((state, previous) => {
      const at = state.justCut?.at
      if (at !== undefined && at !== previous.justCut?.at) show({ kind: 'cut', id: at })
    })

    return () => {
      clearTimeout(timer)
      offSave()
      offCut()
    }
  }, [])

  return stamp
}
