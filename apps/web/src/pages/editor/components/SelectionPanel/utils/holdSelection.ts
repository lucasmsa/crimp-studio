import type { Hold } from '@/stores/wallStore'
import { colors } from '@/lib/colors'

export function holdSelectionAppearance(holds: Hold[]) {
  const first = holds[0]
  const firstColor = first ? first.color ?? colors.holds[first.type] : undefined
  const uniform = holds.every((hold) =>
    (hold.color ?? colors.holds[hold.type]).toUpperCase() === firstColor?.toUpperCase(),
  )
  return {
    color: uniform ? firstColor : undefined,
    mixed: !uniform,
    single: holds.length === 1 ? first : undefined,
  }
}
