import { useUnavailableReasonStore, type ReasonSurface } from '@/stores/unavailableReason'

/** The reason showing on one surface, and how a control there puts its own up */
export function useUnavailableReason(surface: ReasonSurface) {
  const reason = useUnavailableReasonStore((state) => (state.reason?.surface === surface ? state.reason.text : null))
  const explainOn = useUnavailableReasonStore((state) => state.explain)
  const withdrawOn = useUnavailableReasonStore((state) => state.withdraw)

  return {
    reason,
    explain: (text: string) => explainOn(surface, text),
    withdraw: (text: string) => withdrawOn(surface, text),
  }
}
