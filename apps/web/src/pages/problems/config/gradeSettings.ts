import { BETA } from '@crimp-studio/route-gen'

const share = (value: number) => `${Math.round(value * 100)}%`
const times = (value: number) => `×${value}`

/** The solver's fixed settings, as "How the grade works" lists them (ADR-029) */
export const GRADE_SETTINGS = [
  { key: 'footShare', value: share(BETA.footLoad) },
  { key: 'roofLoss', value: share(BETA.overhangFootLoss) },
  { key: 'footHoldLoss', value: share(BETA.footHardnessLoss) },
  { key: 'load', value: times(BETA.loadWeight) },
  { key: 'stretch', value: times(BETA.extensionWeight) },
  { key: 'balance', value: times(BETA.barnDoorWeight) },
  { key: 'jump', value: String(BETA.jumpDifficulty) },
  { key: 'match', value: times(BETA.matchWeight) },
  { key: 'sharedFoot', value: times(BETA.sharedFootWeight) },
  { key: 'crossedFeet', value: String(BETA.crossedFeetDifficulty) },
] as const
