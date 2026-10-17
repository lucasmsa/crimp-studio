import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { STAMP_SPECS } from '@/lib/rive/momentSpecs'
import type { StampKind } from '@/lib/rive/moments'
import { useRiveMoment } from '../useRiveMoment'

/**
 * One stamp play: sets the saved word in the current locale, then fires the
 * trigger once the file is ready. A new stamp is a new mount, so it plays again.
 */
export function useStampMoment(kind: StampKind) {
  const { t } = useTranslation()
  const moment = useRiveMoment(STAMP_SPECS[kind])
  const { status, fire, setText } = moment
  const fired = useRef(false)

  useEffect(() => {
    if (status !== 'ready' || fired.current) return
    if (kind === 'saved') setText('Word', t('editor.saveState.saved').toUpperCase())
    fire('stamp')
    fired.current = true
  }, [status, kind, fire, setText, t])

  return moment
}
