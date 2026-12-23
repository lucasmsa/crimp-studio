import type { Beta, Climber, Motion } from '@crimp-studio/route-gen'
import { planClimb } from './planClimb'

export interface MotionRequest {
  beta: Beta
  climber: Climber
}
export type MotionReply = Motion

/* Planning takes long enough to drop frames, about 0.2 s */
self.onmessage = ({ data }: MessageEvent<MotionRequest>) => {
  self.postMessage(planClimb(data.beta, data.climber) satisfies MotionReply)
}
