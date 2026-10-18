import { useUnavailableReasonStore, type ReasonSurface } from '@/stores/unavailableReason'

/** The reason showing on one surface, and how a control there puts its own up */
export function useUnavailableReason(surface: ReasonSurface) {
  const reason = useUnavailableReasonStore((state) => (state.reason?.surface === surface ? state.reason.text : null))
  const explainOn = useUnavailableReasonStore((state) => state.explain)

  return {
    reason,
    explain: (text: string) => explainOn(surface, text),
  }
}
