import { Line } from '@react-three/drei'
import { colors } from '@/lib/colors'
import type { CruxArrow } from '../../utils/problemMarks'
import { TapeStrip3D } from './TapeStrip3D'

const ARROW_WIDTH_PX = 4

export function CruxArrow3D({ arrow }: { arrow: CruxArrow }) {
  return (
    <group>
      <Line points={arrow.points} color={colors.problem.ink} lineWidth={ARROW_WIDTH_PX} dashed dashSize={0.05} gapSize={0.035} />
      <Line points={arrow.head} color={colors.problem.ink} lineWidth={ARROW_WIDTH_PX} />
      <TapeStrip3D strip={arrow.label} />
    </group>
  )
}
