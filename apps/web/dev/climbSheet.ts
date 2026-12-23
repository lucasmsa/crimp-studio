/* Draws a climb as a contact sheet, on walls the app has no problem saved for. Loaded by tools/climber/sheet.mjs into the dev server's page. */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { frameAt, planMotion, type Limb } from '@crimp-studio/route-gen'
import { buildClimberFigure } from '../src/pages/problems/utils/climberFigure'
import { CLIMBER, CLIMBS, holdsOf, type ClimbName } from './climbs'
import { buildHumanFigure, type Look } from './human/humanFigure'

export interface SheetRequest { climb: ClimbName; angle: number; grade: number; seed: number; from: number; to: number; count: number; columns: number; turn: number; still: number; focus: string; far: number; tile: [number, number]; who: string }

const isLimb = (name: string): name is Limb => ['LH', 'RH', 'LF', 'RF'].includes(name)

export async function drawSheet(request: SheetRequest): Promise<string> {
  const beta = CLIMBS[request.climb](request)
  const began = performance.now(), motion = planMotion(beta, CLIMBER), took = performance.now() - began
  const { scene: model } = await new GLTFLoader().loadAsync('/models/climber.glb')
  const [body, look] = request.who.split('-')
  const figure = body === 'mannequin' ? buildClimberFigure(model) : buildHumanFigure((await new GLTFLoader().loadAsync(`/dev/human/${body}.glb`)).scene, model, look as Look), scene = new THREE.Scene()
  scene.background = new THREE.Color('#e9e6df')
  scene.add(figure.root, new THREE.HemisphereLight('#ffffff', '#b8b0a4', 2))
  const sun = new THREE.DirectionalLight('#ffffff', 2)
  sun.position.set(2, 5, 6)
  scene.add(sun)
  const a = request.angle * Math.PI / 180
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.2), new THREE.MeshLambertMaterial({ color: '#d9cfbf' }))
  wall.rotation.x = a
  wall.position.set(0, 0.3 + 1.9 * Math.cos(a), 1.9 * Math.sin(a) - 0.01)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshLambertMaterial({ color: '#c3bcae' }))
  floor.rotation.x = -Math.PI / 2
  scene.add(wall, floor)
  for (const hold of holdsOf(beta)) {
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
    const [x, y, z] = frame.pelvis.at.map((value) => value / 100), aim = request.focus === 'head' ? new THREE.Vector3(...frame.head).multiplyScalar(0.01) : isLimb(request.focus) ? new THREE.Vector3(...frame.limbs[request.focus].end).multiplyScalar(0.01) : request.still ? middle.clone() : new THREE.Vector3(x, y + 0.15, z)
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
