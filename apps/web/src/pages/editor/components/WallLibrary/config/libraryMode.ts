/** Which button opened the library, which is all that differs between the three */
export type LibraryMode = 'save' | 'load' | 'new'

interface LibraryCopy {
  titleKey: string
  /** Shown above the list when there is nothing in it yet */
  emptyKey: string
  /** Whether picking a slot writes into it or opens it */
  picks: 'overwrite' | 'open'
  /** Whether the saved walls are listed at all */
  listsWalls: boolean
  /** What the button that goes ahead and loses the wall on screen says */
  confirmGoKey: string
}

export const LIBRARY_COPY: Record<LibraryMode, LibraryCopy> = {
  save: {
    titleKey: 'editor.library.saveTitle',
    emptyKey: 'editor.library.emptySave',
    picks: 'overwrite',
    listsWalls: true,
    confirmGoKey: 'editor.library.confirm.anyway',
  },
  load: {
    titleKey: 'editor.library.loadTitle',
    emptyKey: 'editor.library.emptyLoad',
    picks: 'open',
    listsWalls: true,
    confirmGoKey: 'editor.library.confirm.anyway',
  },
  /* Starting fresh needs no list: the card is the question and its answers */
  new: {
    titleKey: 'editor.library.newTitle',
    emptyKey: 'editor.library.emptyLoad',
    picks: 'open',
    listsWalls: false,
    confirmGoKey: 'editor.library.confirm.startNew',
  },
}
