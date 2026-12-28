/* The mannequin and the two humans on one climb, side by side (ADR-033). Open /dev/human/index.html on the dev server. */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { frameAt, planMotion, type Frame, type GenHold, type Motion } from '@crimp-studio/route-gen'
import { buildClimberFigure } from '../../src/pages/problems/utils/climberFigure'
import { getModelVariants } from '../../src/pages/editor/components/WallCanvas3D/utils/holdModels'
import '../../src/index.css'
import { CLIMBER, CLIMBS, type ClimbName } from '../climbs'
import { realHolds } from '../realHolds'
import { buildHumanFigure } from '../../src/pages/problems/utils/humanFigure'
import { CLIMBER_BODIES } from '../../src/pages/problems/config/climberConfig'

const REST_AT_TOP_S = 1.5
const FAR = 4.7
/** What the camera follows: how far off, and how high over it, as a share of that */
const WATCH = { body: { far: FAR, tall: 0.07 }, hand: { far: 0.95, tall: 0.45 }, foot: { far: 1.1, tall: 0.25 } }
type Watched = keyof typeof WATCH

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const stage = find('stage'), play = find<HTMLButtonElement>('play'), time = find<HTMLInputElement>('time'), clock = find('clock')
const climb = find<HTMLSelectElement>('climb'), angle = find<HTMLInputElement>('angle'), lean = find('lean'), problem = find('problem')
const picker = find('picker'), hold = find<HTMLSelectElement>('hold')
for (const type of ['jug', 'crimp', 'sloper', 'pinch', 'pocket', 'volume'] as const) getModelVariants(type).forEach((_, i) => hold.add(new Option(`${type} ${i + 1}`, `${type}:${i}`)))

const renderer = new THREE.WebGLRenderer({ canvas: find<HTMLCanvasElement>('view'), antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(Math.min(2, devicePixelRatio))
renderer.setScissorTest(true)
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50), controls = new OrbitControls(camera, stage)
scene.background = new THREE.Color('#e9e6df')
const sun = new THREE.DirectionalLight('#ffffff', 2)
sun.position.set(2, 5, 6)
scene.add(sun, new THREE.HemisphereLight('#ffffff', '#b8b0a4', 2))
const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshLambertMaterial({ color: '#c3bcae' }))
floor.rotation.x = -Math.PI / 2
const wall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.4), new THREE.MeshLambertMaterial({ color: '#d9cfbf' }))
let holds = new THREE.Group()
scene.add(floor, wall, holds)

const load = (path: string) => new GLTFLoader().loadAsync(path).then((file) => file.scene)
const [model, man, woman] = await Promise.all([load('/models/climber.glb'), load(CLIMBER_BODIES.man), load(CLIMBER_BODIES.woman)])
const everyone = [buildClimberFigure(model), buildHumanFigure(man, model), buildHumanFigure(woman, model)]
everyone.forEach(({ root }) => scene.add(root))

let motion: Motion, at = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, drawn = -1, watched: Watched = 'body'

function aimOf({ pelvis, limbs }: Frame) {
  if (watched !== 'body') return new THREE.Vector3(...limbs[watched === 'hand' ? 'RH' : 'RF'].end).multiplyScalar(0.01)
  const [x, y, z] = pelvis.at
  return new THREE.Vector3(x / 100, y / 100 + 0.15, z / 100)
}

function turnTo(degrees: number, watch: Watched = 'body') {
  watched = watch
  const turn = degrees * Math.PI / 180, { far, tall } = WATCH[watch]
  controls.target.copy(aimOf(frameAt(motion, at)))
  camera.position.copy(controls.target).add(new THREE.Vector3(Math.sin(turn) * far, far * tall, Math.cos(turn) * far))
}

let asked = 0
async function plan() {
  const mine = ++asked
  const degrees = Number(angle.value), a = degrees * Math.PI / 180
  lean.textContent = `${degrees}°`
  problem.textContent = ''
  const close = climb.value === 'close', [type, model] = hold.value.split(':')
  picker.hidden = !close
  try {
    const beta = CLIMBS[climb.value as ClimbName]({ angle: degrees, grade: 4, seed: 1, type: type as GenHold['type'] })
    const real = await realHolds(beta, close ? Number(model) : undefined)
    if (mine !== asked) return
    motion = planMotion(beta, CLIMBER, real.shapes)
    scene.remove(holds)
    holds = real.group
    scene.add(holds)
  } catch {
    problem.textContent = `No way up this climb at ${degrees}°. Still showing the last one.`
    return
  }
  wall.rotation.x = a
  wall.position.set(0, 0.3 + 1.9 * Math.cos(a), 1.9 * Math.sin(a) - 0.01)
  at = 0
  drawn = -1
}

function setPlaying(now: boolean) {
  playing = now
  play.textContent = now ? 'Pause' : 'Play'
}

function draw() {
  const width = stage.clientWidth, height = stage.clientHeight, w = width / everyone.length, h = height
  if (renderer.domElement.width !== Math.floor(width * renderer.getPixelRatio()) || renderer.domElement.height !== Math.floor(height * renderer.getPixelRatio())) renderer.setSize(width, height, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  if (at !== drawn) {
    const frame = frameAt(motion, at), moved = aimOf(frame).sub(controls.target)
    controls.target.add(moved)
    camera.position.add(moved)
    everyone.forEach((figure) => figure.pose(frame, CLIMBER))
    drawn = at
    time.value = String(at / motion.seconds)
    clock.textContent = `${at.toFixed(1)} s`
  }
  controls.update()
  everyone.forEach((figure, i) => {
    everyone.forEach(({ root }) => { root.visible = root === figure.root })
    renderer.setViewport(i * w, 0, w, h)
    renderer.setScissor(i * w, 0, w, h)
    renderer.render(scene, camera)
  })
}

let last = performance.now(), waited = 0
function tick(now: number) {
  const passed = Math.min(0.1, (now - last) / 1000)
  last = now
  if (playing) {
    if (at < motion.seconds) at = Math.min(motion.seconds, at + passed)
    else if ((waited += passed) > REST_AT_TOP_S) at = waited = 0
  }
  draw()
  requestAnimationFrame(tick)
}

play.addEventListener('click', () => setPlaying(!playing))
time.addEventListener('input', () => { setPlaying(false); at = Number(time.value) * motion.seconds })
climb.addEventListener('change', async () => {
  await plan()
  if (climb.value === 'close') turnTo(-40, 'hand')
  else if (watched !== 'body') turnTo(25)
})
hold.addEventListener('change', plan)
angle.addEventListener('input', () => { lean.textContent = `${angle.value}°` })
angle.addEventListener('change', plan)
document.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach((button) => button.addEventListener('click', () => turnTo(Number(button.dataset.turn), (button.dataset.watch ?? 'body') as Watched)))
find('save').addEventListener('click', () => {
  draw()
  Object.assign(document.createElement('a'), { href: renderer.domElement.toDataURL('image/png'), download: `climbers-${at.toFixed(1)}s.png` }).click()
})

controls.enablePan = false
controls.minDistance = 0.4
controls.maxDistance = 7
await plan()
turnTo(25)
setPlaying(playing)
requestAnimationFrame(tick)
