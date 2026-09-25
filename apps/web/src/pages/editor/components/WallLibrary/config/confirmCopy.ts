interface ConfirmState {
  /** The wall changed since it was last saved or opened */
  unsaved: boolean
  /** The library holds the wall on screen exactly as it is */
  kept: boolean
}

interface ConfirmCopy {
  messageKey: string
  /** Saving first only means something when the library lacks this wall */
  offersSaveFirst: boolean
}

/** What the card says before replacing the wall on screen, and whether it offers to save it */
export function getConfirmCopy({ unsaved, kept }: ConfirmState): ConfirmCopy {
  if (kept) return { messageKey: 'editor.library.confirm.kept', offersSaveFirst: false }
  if (unsaved) return { messageKey: 'editor.library.confirm.title', offersSaveFirst: true }
  return { messageKey: 'editor.library.confirm.clean', offersSaveFirst: true }
}
