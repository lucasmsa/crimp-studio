import { useState } from 'react'

type ProblemsDialog = 'mine' | 'how' | null

/** Which of the page's two sheets is open: your kept problems, or how the grade works */
export function useProblemsDialogs(showKept: (id: string) => void) {
  const [open, setOpen] = useState<ProblemsDialog>(null)

  return {
    mineOpen: open === 'mine',
    howOpen: open === 'how',
    openMine: () => setOpen('mine'),
    openHow: () => setOpen('how'),
    close: () => setOpen(null),
    /** Picking a kept problem lights it on the wall and puts the list away */
    showKeptAndClose: (id: string) => {
      showKept(id)
      setOpen(null)
    },
  }
}
