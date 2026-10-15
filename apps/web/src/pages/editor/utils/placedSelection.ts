/** The selection is only the hold the last tap placed, not something picked by hand */
export function isPlacedSelection(selectedHoldIds: string[], placedHoldId: string | null): boolean {
  return placedHoldId !== null && selectedHoldIds.length === 1 && selectedHoldIds[0] === placedHoldId
}
