import { isFingerHeart } from './fingerHeart.js'

const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const minus = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z
const unit = a => {
  const n = Math.hypot(a.x, a.y, a.z) || 1
  return { x: a.x / n, y: a.y / n, z: a.z / n }
}
const cross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
})
const angle = (a, b, c) => Math.acos(Math.max(-1, Math.min(1, dot(unit(minus(a, b)), unit(minus(c, b))))))

function measureFingers(p, palm) {
  return [5, 9, 13, 17].map(mcp => {
    const pip = angle(p[mcp], p[mcp + 1], p[mcp + 2])
    const dip = angle(p[mcp + 1], p[mcp + 2], p[mcp + 3])
    const reach = dist3(p[mcp], p[mcp + 3]) / palm
    return {
      pip,
      dip,
      reach,
      extended: pip > 2.48 && dip > 2.35 && reach > 0.49,
      curled: (pip < 2.09 && reach < 0.76) || reach < 0.38,
    }
  })
}

export function analyzeHand(result, aspect = 4 / 3) {
  const raw = result?.landmarks?.[0]
  if (raw?.length !== 21) return null
  const screen = raw.map(({ x, y, z }) => ({ x: x * aspect, y, z: z * aspect }))
  const p = result.worldLandmarks?.[0]?.length === 21 ? result.worldLandmarks[0] : screen
  const palm = (dist3(p[0], p[9]) + dist3(p[5], p[17])) * 0.5 || 0.001
  const projectedSpan = (dist2(screen[0], screen[9]) + dist2(screen[5], screen[17])) * 0.5
  const fingers = measureFingers(p, palm)

  const thumbReach = dist3(p[4], p[5]) / palm
  const thumbBend = angle(p[2], p[3], p[4])
  const worldPinch = dist3(p[4], p[8]) / palm
  const screenPinch = dist2(screen[4], screen[8]) / Math.max(0.01, projectedSpan)
  const facing = Math.abs(cross(unit(minus(screen[5], screen[17])), unit(minus(screen[9], screen[0]))).z)
  const pinch = Math.max(worldPinch * 0.70 + screenPinch * 0.30, screenPinch * 0.78)
  const curledCount = fingers.filter(f => f.curled || (f.pip < 2.28 && f.reach < 0.85)).length
  // One partly occluded finger or a thumb resting outside the fist is common.
  const isFist = (curledCount === 4 || (curledCount >= 3 && thumbBend < 2.6)) &&
    fingers.every(f => f.reach < 0.98 && !f.extended) && thumbReach < 1.05
  const heartMetrics = { facing, pinch, screenPinch, worldPinch, thumbBend, thumbReach, palmSpan: projectedSpan }
  let heart = isFingerHeart(screen, fingers, heartMetrics)
  // Occluded fingertip depth can bend an otherwise clear finger heart in world space.
  // Retry its image geometry while keeping the measured 3D tip-separation checks.
  if (!heart && p !== screen && !isFist) {
    const screenPalm = (dist3(screen[0], screen[9]) + dist3(screen[5], screen[17])) * 0.5 || 0.001
    heart = isFingerHeart(screen, measureFingers(screen, screenPalm), {
      ...heartMetrics,
      thumbBend: angle(screen[2], screen[3], screen[4]),
      thumbReach: dist3(screen[4], screen[5]) / screenPalm,
    })
  }

  const indexBends = fingers[0].pip < 2.31 || fingers[0].dip < 2.24
  const bending = indexBends || thumbBend < 2.48
  const thumbAbove = (p[4].y - p[5].y) / palm
  const tipsTogether = !isFist && thumbAbove > -0.40 && screenPinch < 0.34 && worldPinch < 0.80
  const pinchContact = !heart && (tipsTogether || (!isFist && bending && worldPinch < 0.58 && screenPinch < 0.42))
  const extendedCount = fingers.filter(f => f.extended || (f.pip > 2.25 && f.dip > 2.05 && f.reach > 0.60)).length
  // An open palm need not have a perfectly straight, spread-out thumb.
  const open = !isFist && !heart && extendedCount >= 3 && screenPinch > 0.33

  return {
    fist: isFist,
    open,
    palmOpen: extendedCount >= 3,
    heart,
    pinchContact,
    x: 1 - (raw[0].x + raw[5].x + raw[9].x + raw[17].x) * 0.25,
    // Screen-space size avoids noisy estimated depth driving camera zoom.
    span: projectedSpan,
  }
}
