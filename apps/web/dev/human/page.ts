/* The mannequin and three human looks on one climb, side by side, to pick from (ADR-033). Open /dev/human/index.html on the dev server. */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { frameAt, planMotion, type Frame, type Motion } from '@crimp-studio/route-gen'
import { buildClimberFigure } from '../../src/pages/problems/utils/climberFigure'
import '../../src/index.css'
import { CLIMBER, CLIMBS, holdsOf, type ClimbName } from '../climbs'
import { buildHumanFigure, type HumanFigure, type Look } from './humanFigure'

type Body = 'man' | 'woman'
const LOOKS: Look[] = ['a', 'b', 'c']
const REST_AT_TOP_S = 1.5
const FAR = 4.7

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const stage = find('stage'), play = find<HTMLButtonElement>('play'), time = find<HTMLInputElement>('time'), clock = find('clock')
const climb = find<HTMLSelectElement>('climb'), angle = find<HTMLInputElement>('angle'), lean = find('lean'), problem = find('problem')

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
const wall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.4), new THREE.MeshLambertMaterial({ color: '#d9cfbf' })), holds = new THREE.Group()
scene.add(floor, wall, holds)
const holdShape = new THREE.SphereGeometry(0.04, 20, 12), holdColour = new THREE.MeshLambertMaterial({ color: '#e08a2c' })

const load = (path: string) => new GLTFLoader().loadAsync(path).then((file) => file.scene)
const [model, man, woman] = await Promise.all([load('/models/climber.glb'), load('/dev/human/man.glb'), load('/dev/human/woman.glb')])
const mannequin = buildClimberFigure(model)
const humans: Record<Body, HumanFigure[]> = { man: LOOKS.map((look) => buildHumanFigure(man, model, look)), woman: LOOKS.map((look) => buildHumanFigure(woman, model, look)) }
const everyone = [mannequin, ...humans.man, ...humans.woman]
everyone.forEach(({ root }) => scene.add(root))

let body: Body = 'man', motion: Motion, at = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, drawn = -1

function aimOf({ pelvis }: Frame) {
  const [x, y, z] = pelvis.at
  return new THREE.Vector3(x / 100, y / 100 + 0.15, z / 100)
}

function turnTo(degrees: number) {
  const turn = degrees * Math.PI / 180
  controls.target.copy(aimOf(frameAt(motion, at)))
  camera.position.copy(controls.target).add(new THREE.Vector3(Math.sin(turn) * FAR, FAR * 0.07, Math.cos(turn) * FAR))
}

function plan() {
  const degrees = Number(angle.value), a = degrees * Math.PI / 180
  lean.textContent = `${degrees}°`
  problem.textContent = ''
  try {
    const beta = CLIMBS[climb.value as ClimbName]({ angle: degrees, grade: 4, seed: 1 })
    motion = planMotion(beta, CLIMBER)
    holds.clear()
    for (const hold of holdsOf(beta)) {
      const dot = new THREE.Mesh(holdShape, holdColour)
      dot.scale.z = 0.6
      dot.position.set(...hold.position).multiplyScalar(0.01)
      holds.add(dot)
    }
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
  const width = stage.clientWidth, height = stage.clientHeight, columns = width > 712 ? 4 : 2, rows = 4 / columns, w = width / columns, h = height / rows
  if (renderer.domElement.width !== Math.floor(width * renderer.getPixelRatio()) || renderer.domElement.height !== Math.floor(height * renderer.getPixelRatio())) renderer.setSize(width, height, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  const shown = [mannequin, ...humans[body]]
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
  shown.forEach((figure, i) => {
    everyone.forEach(({ root }) => { root.visible = root === figure.root })
    const left = (i % columns) * w, bottom = height - (Math.floor(i / columns) + 1) * h
    renderer.setViewport(left, bottom, w, h)
    renderer.setScissor(left, bottom, w, h)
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
climb.addEventListener('change', plan)
angle.addEventListener('input', () => { lean.textContent = `${angle.value}°` })
angle.addEventListener('change', plan)
document.querySelectorAll<HTMLButtonElement>('[data-body]').forEach((button) => button.addEventListener('click', () => {
  body = button.dataset.body as Body
  document.querySelectorAll('[data-body]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)))
}))
document.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach((button) => button.addEventListener('click', () => turnTo(Number(button.dataset.turn))))
find('save').addEventListener('click', () => {
  draw()
  Object.assign(document.createElement('a'), { href: renderer.domElement.toDataURL('image/png'), download: `climber-${body}-${at.toFixed(1)}s.png` }).click()
})

controls.enablePan = false
controls.minDistance = 0.8
controls.maxDistance = 7
plan()
turnTo(25)
setPlaying(playing)
requestAnimationFrame(tick)
