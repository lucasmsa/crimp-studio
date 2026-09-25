import { describe, expect, it } from 'vitest'
import { getConfirmCopy } from '../confirmCopy'

describe('getConfirmCopy', () => {
  it('asks to save first when the wall has changes', () => {
    expect(getConfirmCopy({ unsaved: true, kept: false })).toEqual({ messageKey: 'editor.library.confirm.title', offersSaveFirst: true })
  })

  it('says the wall opens again when the library holds it as it is', () => {
    expect(getConfirmCopy({ unsaved: false, kept: true })).toEqual({ messageKey: 'editor.library.confirm.kept', offersSaveFirst: false })
  })

  it('warns that an unsaved wall goes for good', () => {
    expect(getConfirmCopy({ unsaved: false, kept: false })).toEqual({ messageKey: 'editor.library.confirm.clean', offersSaveFirst: true })
  })
})
