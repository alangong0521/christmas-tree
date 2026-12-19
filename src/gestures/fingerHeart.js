function crossing(thumbBase, thumbTip, indexBase, indexTip) {
  const tx = thumbTip.x - thumbBase.x
  const ty = thumbTip.y - thumbBase.y
  const ix = indexTip.x - indexBase.x
  const iy = indexTip.y - indexBase.y
  const dx = indexBase.x - thumbBase.x
  const dy = indexBase.y - thumbBase.y
  const det = tx * iy - ty * ix
  if (Math.abs(det) < 1e-6) return null
  return {
    thumb: (dx * iy - dy * ix) / det,
    index: (dx * ty - dy * tx) / det,
  }
}

export function isFingerHeart(screen, fingers, metrics) {
  const [index, ...remaining] = fingers
  const { facing, pinch, screenPinch, worldPinch, thumbBend, thumbReach, palmSpan } = metrics
  // Keep the common gate looser than each pose-specific check below. The old
  // gate rejected relaxed touching/wide hearts before those paths could run.
  if (index.pip < 1.65 || index.dip < 1.90 || index.reach < 0.50 || thumbBend < 2.05) return false
  if (remaining.filter(f => f.curled || (!f.extended && f.reach < 1.05)).length < 2) return false
  if (remaining.some(f => (f.extended && f.reach > 0.8) || f.reach > 1.22)) return false

  const cross = crossing(screen[2], screen[4], screen[6], screen[8])
  const span = Math.max(0.01, palmSpan)
  const sep = (a, b) => Math.hypot(screen[a].x - screen[b].x, screen[a].y - screen[b].y) / span
  const knuckles = sep(3, 7)

  const clearCross =
    index.pip > 2.0 && index.dip > 2.0 && thumbBend > 2.25 &&
    facing > 0.22 && pinch < 0.60 && screenPinch < 0.40 && cross &&
    cross.thumb > 0.23 && cross.thumb < 0.95 &&
    cross.index > 0.19 && cross.index < 0.96 &&
    cross.thumb + cross.index < 1.76

  const tiltedCross =
    index.pip > 1.75 && index.dip > 2.0 && thumbBend > 2.25 &&
    facing > 0.055 && pinch < 0.77 && screenPinch < 0.59 && knuckles < 0.265 &&
    screenPinch > 0.075 && screenPinch + 0.10 > knuckles &&
    (knuckles < 0.225 || screenPinch > knuckles * 1.22) &&
    (knuckles < 0.13 || !cross || (cross.thumb > 0.16 && cross.thumb < 1.07 && cross.index > 0.14 && cross.index < 1.09))

  const baseCross = crossing(screen[2], screen[4], screen[5], screen[6])
  const sideCross =
    facing > 0.095 && screenPinch > 0.23 && screenPinch < 0.78 &&
    sep(3, 6) < 0.21 && screenPinch > sep(3, 6) * 1.65 &&
    index.pip > 1.98 && index.dip > 2.43 && index.reach > 0.67 &&
    baseCross && baseCross.thumb > 0.13 && baseCross.thumb < 0.81 &&
    baseCross.index > 0.34 && baseCross.index < 1.25

  const touchingHeart =
    facing > 0.12 && screenPinch < 0.34 && pinch < 0.45 &&
    thumbBend > 2.20 && index.pip > 2.05 && index.dip > 2.05 && index.reach > 0.58 &&
    remaining.every(f => !f.extended && f.pip < 2.5 && f.reach < 1.05) &&
    sep(3, 7) < 0.30 && sep(3, 6) < 0.42

  const thumbX = screen[4].x - screen[2].x
  const thumbY = screen[4].y - screen[2].y
  const indexX = screen[8].x - screen[5].x
  const indexY = screen[8].y - screen[5].y
  const vAngle = Math.acos(
    Math.max(-1, Math.min(1, (thumbX * indexX + thumbY * indexY) / Math.max(0.0001, Math.hypot(thumbX, thumbY) * Math.hypot(indexX, indexY)))),
  )
  const vHeart =
    facing > 0.14 && index.pip > 2.5 && index.dip > 2.28 && index.reach > 0.72 &&
    thumbBend > 2.42 && thumbReach > 0.66 &&
    screenPinch > 0.22 && screenPinch < 0.95 && vAngle < 1.45 &&
    remaining.every(f => !f.extended && f.reach < 0.98) && sep(3, 7) < 0.36

  const wideHeart =
    facing > 0.08 && index.pip > 1.85 && index.dip > 2.20 && index.reach > 0.80 &&
    thumbBend > 2.25 && thumbReach > 0.65 &&
    screenPinch > 0.26 && screenPinch < 0.92 && worldPinch < 1.10 &&
    remaining.every(f => !f.extended && f.reach < 1.22) && sep(3, 6) < 0.33

  return Boolean(clearCross || tiltedCross || sideCross || touchingHeart || vHeart || wideHeart)
}
