/** Teeth along each torn end, and how far they bite in, as a share of the strip's width */
const TEETH = 5
const BITE = 0.09

/** The outline of a strip torn off a roll: straight sides, ragged ends */
export function tornOutline(width: number, height: number): [number, number][] {
  const bite = height * BITE
  const inset = height * 0.06
  const step = (height - 2 * inset) / TEETH
  const leftEnd = Array.from({ length: TEETH + 1 }, (_, i): [number, number] => [inset + (i % 2 ? bite : 0), inset + i * step])
  const rightEnd = Array.from({ length: TEETH + 1 }, (_, i): [number, number] => [width - inset - (i % 2 ? 0 : bite), height - inset - i * step])
  return [...leftEnd, ...rightEnd]
}

/** Masking tape with an ink outline, lettered when it marks the top or the crux */
export function drawTape(canvas: HTMLCanvasElement, look: { fill: string; ink: string; text: string }) {
  const context = canvas.getContext('2d')
  if (!context) return
  const { width, height } = canvas
  context.clearRect(0, 0, width, height)

  context.beginPath()
  tornOutline(width, height).forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)))
  context.closePath()
  context.fillStyle = look.fill
  context.fill()
  context.lineJoin = 'round'
  context.lineWidth = Math.max(2, height * 0.07)
  context.strokeStyle = look.ink
  context.stroke()

  if (!look.text) return
  context.fillStyle = look.ink
  context.font = `${Math.round(height * 0.6)}px Anton, Impact, sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.letterSpacing = `${Math.round(height * 0.05)}px`
  context.fillText(look.text, width / 2, height / 2 + height * 0.03)
}
