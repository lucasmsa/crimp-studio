import { useEffect, useMemo, useState } from 'react'
import { fromDocument, signatureOf, wallStorage } from '@/lib/walls'
import { useWallStore } from '@/stores/wallStore'
import { useWallLibraryStore } from '@/stores/wallLibrary'

/**
 * The wall's name and whether the library holds it exactly as it is on
 * screen. Compared against the saved copy itself rather than the last marker:
 * a reload marks the restored draft, which may be ahead of its last save.
 */
export function useWallSaveState() {
  const wall = useWallStore((state) => state.wall)
  const [librarySignature, setLibrarySignature] = useState<string | null>(null)
  const [saves, setSaves] = useState(0)

  /* Every save marks the library store, even with an unchanged signature, and
     a raw subscription hears each mark where a selector would dedupe it */
  useEffect(() => useWallLibraryStore.subscribe(() => setSaves((count) => count + 1)), [])

  useEffect(() => {
    let current = true
    wallStorage.read(wall.id).then((result) => {
      if (current) setLibrarySignature(result.ok ? signatureOf(fromDocument(result.document)) : null)
    })
    return () => { current = false }
  }, [wall.id, saves])

  const signature = useMemo(() => signatureOf(wall), [wall])

  return { name: wall.name, saved: librarySignature !== null && librarySignature === signature }
}
