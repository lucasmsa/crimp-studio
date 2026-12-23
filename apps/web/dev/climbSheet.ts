/* Draws a climb as a contact sheet, on walls the app has no problem saved for. Loaded by tools/climber/sheet.mjs into the dev server's page. */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { frameAt, generateSolved, planMotion, type Beta, type BetaStep, type Contacts, type GenHold, type Limb } from '@crimp-studio/route-gen'
import { buildClimberFigure } from '../src/pages/problems/utils/climberFigure'

const CLIMBER = { heightCm: 175, apeIndexCm: 0 }
const TYPES = ['jug', 'crimp', 'sloper', 'pinch', 'pocket'] as const

export interface SheetRequest { climb: string; angle: number; grade: number; seed: number; from: number; to: number; count: number; columns: number; turn: number; still: number; focus: string; far: number; tile: [number, number] }

const isLimb = (name: string): name is Limb => ['LH', 'RH', 'LF', 'RF'].includes(name)

const onWall = (angle: number) => (id: string, x: number, up: number, type: GenHold['type'] = 'crimp'): GenHold => {
  const a = angle * Math.PI / 180
  return { id, type, sizeCm: 8, panelAngleDeg: angle, position: [x, 30 + up * Math.cos(a), up * Math.sin(a)] }
}

/** Every 20 cm a hold, types in turn, like the test walls */
function gridBeta({ angle, grade, seed }: SheetRequest): Beta {
  const at = onWall(angle), holds: GenHold[] = []
  for (let row = 0; row < 18; row++) for (let column = 0; column < 10; column++) holds.push(at(`${row}-${column}`, column * 22 + (row % 2) * 11 - 100, row * 20, TYPES[(row * 3 + column) % 5]))
  const result = generateSolved({ wall: { holds }, climber: CLIMBER, targetGrade: grade, seed })
  if (!result.ok) throw new Error(result.reason)
  return result.candidates[0]
}

/** A low steep start, a jump that cuts the feet, a foot back on, and a finish: the moves of the video ADR-033 aims at */
function cutLooseBeta({ angle }: SheetRequest): Beta {
  const at = onWall(angle)
  const start: Contacts = { LH: at('a', -28, 95), RH: at('b', 25, 108, 'pinch'), LF: at('c', -22, 12, 'jug'), RF: at('d', 42, 30, 'jug') }
  const steps: BetaStep[] = []
  let stance = start
  const step = (limb: BetaStep['limb'], to: BetaStep['to'], dynamic = false) => {
    stance = { ...stance, [limb]: to } as Contacts
    steps.push({ limb, to, dynamic, difficulty: dynamic ? 5 : 3, stance })
  }
  step('LH', at('e', 0, 160))
  step('RH', at('e2', 14, 156))
  step('LF', at('f', -8, 40))
  step('RH', at('g', 20, 262, 'jug'), true)
  step('LH', at('g2', 2, 262, 'jug'))
  step('RF', at('h', 48, 150))
  step('LF', at('i', 0, 128))
  step('RH', at('j', 40, 312, 'sloper'))
  return { start, steps, cruxIndex: 3 }
}

/** One hand on each type of hold in turn */
function gripsBeta({ angle }: SheetRequest): Beta {
  const at = onWall(angle), low = at('low', -20, 100, 'jug')
  const start: Contacts = { LH: low, RH: at('jug', 12, 118, 'jug'), LF: at('c', -20, 20, 'jug'), RF: at('d', 20, 20, 'jug') }
  let stance = start
  const steps = (['crimp', 'sloper', 'pinch', 'pocket', 'volume'] as const).map((type, i): BetaStep => {
    const to = at(type, 12 + (i % 2) * 14, 124 + i * 7, type)
    stance = { ...stance, RH: to }
    return { limb: 'RH', to, dynamic: false, difficulty: 1, stance }
  })
  return { start, steps, cruxIndex: -1 }
}

export async function drawSheet(request: SheetRequest): Promise<string> {
  const beta = { cut: cutLooseBeta, grips: gripsBeta, grid: gridBeta }[request.climb]!(request)
  const began = performance.now(), motion = planMotion(beta, CLIMBER), took = performance.now() - began
  const { scene: model } = await new GLTFLoader().loadAsync('/models/climber.glb')
  const figure = buildClimberFigure(model), scene = new THREE.Scene()
  scene.background = new THREE.Color('#e9e6df')
  scene.add(figure.root, new THREE.HemisphereLight('#ffffff', '#b8b0a4', 2))
  const sun = new THREE.DirectionalLight('#ffffff', 2)
  sun.position.set(2, 5, 6)
  scene.add(sun)
  const a = request.angle * Math.PI / 180
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.2), new THREE.MeshLambertMaterial({ color: '#d9cfbf', side: THREE.DoubleSide }))
  wall.rotation.x = a
  wall.position.set(0, 0.3 + 1.9 * Math.cos(a), 1.9 * Math.sin(a) - 0.01)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshLambertMaterial({ color: '#c3bcae' }))
  floor.rotation.x = -Math.PI / 2
  scene.add(wall, floor)
  const used = new Map([beta.start, ...beta.steps.map((step) => step.stance)].flatMap((stance) => Object.values(stance)).filter((hold): hold is GenHold => typeof hold !== 'string').map((hold) => [hold.id, hold]))
  for (const hold of used.values()) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 20, 12), new THREE.MeshLambertMaterial({ color: '#e08a2c' }))
    dot.scale.z = 0.6
    dot.position.set(...hold.position).multiplyScalar(0.01)
    scene.add(dot)
  }

  const [width, height] = request.tile, { count, columns } = request, rows = Math.ceil(count / columns)
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(width, height)
  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 50), turn = request.turn * Math.PI / 180
  const sheet = document.createElement('canvas')
  sheet.width = width * columns
  sheet.height = height * rows
  const context = sheet.getContext('2d')!
  context.font = '16px monospace'
  const until = Math.min(request.to, motion.seconds), times = Array.from({ length: count }, (_, i) => request.from + (until - request.from) * i / Math.max(1, count - 1))
  /* A still camera, on the middle of the stretch shown, or one that follows a long climb */
  const middle = times.reduce((sum, seconds) => sum.add(new THREE.Vector3(...frameAt(motion, seconds).pelvis.at)), new THREE.Vector3()).multiplyScalar(0.01 / count)
  for (let i = 0; i < count; i++) {
    const seconds = times[i], frame = frameAt(motion, seconds)
    figure.pose(frame, CLIMBER)
    const [x, y, z] = frame.pelvis.at.map((value) => value / 100), aim = isLimb(request.focus) ? new THREE.Vector3(...frame.limbs[request.focus].end).multiplyScalar(0.01) : request.still ? middle.clone() : new THREE.Vector3(x, y + 0.15, z)
    camera.position.copy(aim).add(new THREE.Vector3(Math.sin(turn) * request.far, request.far * 0.07, Math.cos(turn) * request.far))
    camera.lookAt(aim)
    renderer.render(scene, camera)
    context.drawImage(renderer.domElement, (i % columns) * width, Math.floor(i / columns) * height)
    const step = beta.steps[frame.step]
    context.fillText(`${seconds.toFixed(2)}s ${frame.step}:${step.limb}${step.dynamic ? ' jump' : ''}${typeof step.to === 'string' ? ` ${step.to}` : ''}`, (i % columns) * width + 6, Math.floor(i / columns) * height + 18)
  }
  renderer.dispose()
  console.log(`hips ${times.map((seconds) => frameAt(motion, seconds).pelvis.at.map(Math.round).join(',')).join(' ')}`)
  console.log(`planned ${motion.seconds.toFixed(1)} s of climbing in ${took.toFixed(0)} ms, ${beta.steps.length} steps`)
  return sheet.toDataURL('image/jpeg', 0.88)
}
Object.assign(window, { drawSheet })
