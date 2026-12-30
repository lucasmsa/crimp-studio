import { planMotion, type Beta, type Climber, type GenPanel, type HoldShapes, type Motion } from '@crimp-studio/route-gen'
import { hardestHandStep } from './hardestHandStep'

/** Plans the climb of a beta, slowest on the move the card and the arrow call the crux */
export function planClimb(beta: Beta, climber: Climber, shapes?: HoldShapes, panels?: GenPanel[]): Motion {
  return planMotion({ ...beta, cruxIndex: hardestHandStep(beta.steps) }, climber, shapes, panels)
}
