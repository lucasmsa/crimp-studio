import { useEffect, useRef } from 'react'

/** Keeps the current row in view inside its own list. scrollIntoView would drag the page along with it on a phone. */
export function useFollowRow(current: number) {
  const list = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const box = list.current
    const row = box?.children[current]
    if (!box || !row) return
    const view = box.getBoundingClientRect(), at = row.getBoundingClientRect()
    /* Half a view of slack, so the moves on either side show too */
    const middle = at.top + at.height / 2 - (view.top + view.height / 2)
    box.scrollTop += middle
  }, [current])

  return list
}
