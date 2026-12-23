import { planMotion, type Beta, type Climber, type Motion } from '@crimp-studio/route-gen'

export interface MotionRequest {
  beta: Beta
  climber: Climber
}
export type MotionReply = Motion

/* Planning takes long enough to drop frames, about 0.2 s */
self.onmessage = ({ data }: MessageEvent<MotionRequest>) => {
  self.postMessage(planMotion(data.beta, data.climber) satisfies MotionReply)
}
