import { BETA } from '../config/beta'
import { cross, radians, sub, turnedRight, unit } from '../geometry'
import type { GenHold, GenPanel, Vec3 } from '../types'
import { isOnWall, LIMBS, type Contacts, type FootContact, type WallSpot } from './types'

/** A sheet of wall as the climber sees it: its plane, and which places it is straight ahead of */
export interface Front { point: Vec3; normal: Vec3; covers: (x: number, y: number) => boolean }
/**
 * The wall in the axes of a climber who faces it turned by `turnDeg`: x to their right, y up, z toward them. `fronts` is
 * null where every panel is square to them, or none are known: then a hold's own plane is all of the wall there is.
 */
export interface View { turnDeg: number; fronts: Front[] | null }
export type ViewAt = (turnDeg: number) => View

/** A point of the body from the pelvis, and how far off the wall it must be */
export interface Keep { dx: number; dy: number; dz: number; offCm: number }

const { sameTurnDeg } = BETA.facing
const turnOf = (contact: FootContact) => isOnWall(contact) ? contact.panelTurnDeg ?? 0 : 0
const everywhere = () => true

export const squareOn: ViewAt = turnDeg => ({ turnDeg, fronts: null })

export function viewsOf(panels: GenPanel[] = []): ViewAt {
  const known = new Map<number, View>()
  return (turnDeg) => {
    const view = known.get(turnDeg) ?? { turnDeg, fronts: panels.some(panel => Math.abs((panel.panelTurnDeg ?? 0) - turnDeg) > sameTurnDeg) ? panels.flatMap(panel => frontOf(panel, turnDeg)) : null }
    known.set(turnDeg, view)
    return view
  }
}

/** The ways worth facing on these holds: square to each panel in use, and halfway between the outermost two */
export function facingsOn(contacts: Contacts): number[] {
  const turns: number[] = []
  for (const turn of LIMBS.map(limb => contacts[limb]).filter(isOnWall).map(turnOf)) if (turns.every(other => Math.abs(other - turn) > sameTurnDeg)) turns.push(turn)
  return turns.length < 2 ? turns : [...turns, (Math.min(...turns) + Math.max(...turns)) / 2]
}

export const intoView = (at: Vec3, turnDeg: number) => turnedRight(at, -radians(turnDeg))
export const outOfView = (at: Vec3, turnDeg: number) => turnedRight(at, radians(turnDeg))

/** The same contacts in the climber's own axes */
export function contactsIn(contacts: Contacts, turnDeg: number): Contacts {
  if (turnDeg === 0) return contacts
  const seen = <T extends GenHold | WallSpot>(at: T): T => ({ ...at, position: intoView(at.position, turnDeg), panelTurnDeg: turnOf(at) - turnDeg })
  const foot = (at: FootContact) => isOnWall(at) ? seen(at) : at
  return { LH: seen(contacts.LH), RH: seen(contacts.RH), LF: foot(contacts.LF), RF: foot(contacts.RF) }
}

/** What a body over these contacts has to stay in front of; null when the plane of each hold, square to the climber, says it all */
export function frontsFor({ fronts }: View, seen: Contacts): Front[] | null {
  if (fronts) return fronts
  const holds = LIMBS.map(limb => seen[limb]).filter(isOnWall)
  return holds.some(hold => Math.abs(turnOf(hold)) > sameTurnDeg) ? holds.map(hold => ({ point: hold.position, normal: normalOf(hold.panelAngleDeg, turnOf(hold)), covers: everywhere })) : null
}

/** How far out the pelvis has to be for every point of the body to be clear of the sheets it is in front of; null beside the wall */
export function depthClear(fronts: Front[], x: number, y: number, keeps: Keep[]): number | null {
  let z = -Infinity
  for (const { dx, dy, dz, offCm } of keeps) for (const { point, normal, covers } of fronts) {
    const px = x + dx, py = y + dy
    if (covers(px, py)) z = Math.max(z, point[2] + (offCm - normal[0] * (px - point[0]) - normal[1] * (py - point[1])) / normal[2] - dz)
  }
  return z === -Infinity ? null : z
}

export function normalOf(angleDeg: number, turnDeg: number): Vec3 {
  const lean = radians(angleDeg)
  return turnedRight([0, -Math.sin(lean), Math.cos(lean)], radians(turnDeg))
}

function frontOf({ outline }: GenPanel, turnDeg: number): Front[] {
  const corners = outline.map(at => intoView(at, turnDeg))
  const area = corners.reduce<Vec3>((sum, at, i) => {
    const part = cross(sub(at, corners[0]), sub(corners[(i + 1) % corners.length], corners[0]))
    return [sum[0] + part[0], sum[1] + part[1], sum[2] + part[2]]
  }, [0, 0, 0])
  const facing = Math.sign(area[2]), normal = unit([area[0] * facing, area[1] * facing, area[2] * facing])
  /* Edge-on, there is nothing of it straight ahead */
  if (normal[2] < BETA.planeCosMin) return []
  const edges = corners.map(([ax, ay], i) => { const [bx, by] = corners[(i + 1) % corners.length]; return { ax, ay, dx: facing * (bx - ax), dy: facing * (by - ay) } })
  return [{ point: corners[0], normal, covers: (x, y) => edges.every(({ ax, ay, dx, dy }) => dx * (y - ay) - dy * (x - ax) >= -1e-6) }]
}
