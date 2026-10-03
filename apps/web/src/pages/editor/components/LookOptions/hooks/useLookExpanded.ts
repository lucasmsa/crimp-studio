import { useCallback, useState } from 'react'

/** Open or closed outlives the session, so LOOK opens the way it was left */
export const LOOK_OPEN_KEY = 'crimp.editor.lookOpen'

/* Storage can be missing or refuse (private windows, blocked site data); LOOK
   then starts closed and stays a per-visit choice */
function readOpen(): boolean {
  try {
    return localStorage.getItem(LOOK_OPEN_KEY) === 'true'
  } catch {
    return false
  }
}

function writeOpen(open: boolean) {
  try {
    localStorage.setItem(LOOK_OPEN_KEY, String(open))
  } catch {
    /* Nothing to do: the row still opens, it just will not remember */
  }
}

/** LOOK is collapsed by default, so the rail stays short until you ask for more */
export function useLookExpanded() {
  const [open, setOpen] = useState(readOpen)

  const toggle = useCallback(() => {
    setOpen((previous) => {
      writeOpen(!previous)
      return !previous
    })
  }, [])

  return { open, toggle }
}
