import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { HandController } from '../src/gestures/HandController.js'
import { analyzeHand } from '../src/gestures/landmarks.js'
import { isFingerHeart } from '../src/gestures/fingerHeart.js'

// Recorded MediaPipe samples shared by the sibling birthday project.
const samples = JSON.parse(readFileSync(new URL('./hand-landmarks.json', import.meta.url)))
const hand = (kind = 'move', x = 0.5, span = 0.2) => ({
  x, span, heart: kind === 'heart', fist: kind === 'fist',
  open: kind === 'open', palmOpen: kind === 'open', pinchContact: kind === 'pinch',
})
function setup() {
  const actions = [], motions = [], labels = []
  const controller = new HandController({
    onAction: action => actions.push(action),
    onMotion: motion => motions.push(motion),
    onGestureLabel: label => labels.push(label),
  })
  return { controller, actions, motions, labels }
}
function feed(controller, start, end, makeHand, fps = 30) {
  for (let t = start; t <= end + 0.001; t += 1000 / fps) controller.update(makeHand(t), t)
}

test('recorded hearts, fists, palms and fingertip pinches remain distinct', () => {
  for (const name of ['heart', 'heartTilt']) {
    const result = analyzeHand(samples[name].result, samples[name].aspect)
    assert(result.heart, name)
    assert(!result.fist, name)
  }
  for (const name of ['fist', 'palm', 'pinchFlat', 'pinchWrench', 'pinchCurled', 'pinchTips', 'pinchGap']) {
    assert(!analyzeHand(samples[name].result, samples[name].aspect).heart, name)
  }
  assert(analyzeHand(samples.palm.result, samples.palm.aspect).open)
  assert(analyzeHand(samples.fist.result, samples.fist.aspect).fist)
  for (const name of ['pinchTips', 'pinchFlat', 'pinchWrench']) {
    assert(analyzeHand(samples[name].result, samples[name].aspect).pinchContact, name)
  }
})

test('heart recognition is invariant under image translation, scale and mirroring', () => {
  for (const name of ['heart', 'heartTilt']) for (const scale of [0.6, 1, 1.15]) for (const mirror of [1, -1]) {
    const sample = structuredClone(samples[name])
    for (const p of sample.result.landmarks[0]) {
      p.x = 0.5 + (p.x - 0.5) * scale * mirror
      p.y = 0.5 + (p.y - 0.5) * scale
      p.z *= scale
    }
    assert(analyzeHand(sample.result, sample.aspect).heart, `${name}, scale ${scale}, mirror ${mirror}`)
  }
})

test('an open palm allows a folded thumb, and a fist allows the thumb outside', () => {
  for (const name of ['palm', 'fist']) {
    const sample = structuredClone(samples[name])
    for (const points of [sample.result.landmarks[0], sample.result.worldLandmarks?.[0]].filter(Boolean)) {
      const base = points[5], tip = points[4]
      for (const axis of ['x', 'y', 'z']) {
        tip[axis] = base[axis] + (tip[axis] - base[axis]) * (name === 'palm' ? 0.12 : 2)
      }
    }
    const result = analyzeHand(sample.result, sample.aspect)
    assert(name === 'palm' ? result.open : result.fist, name)
    assert(!result.heart, name)
  }
})

test('forming a fist while moving is responsive instead of blocked by rotation', () => {
  const { controller, actions } = setup()
  feed(controller, 0, 200, t => hand('fist', 0.4 + t * 0.0006))
  assert.deepEqual(actions, ['tree'])
})

test('a visibly crossed heart can have relaxed distal joints and thumb', () => {
  const sample = samples.heart
  const screen = sample.result.landmarks[0].map(p => ({ ...p, x: p.x * sample.aspect, z: p.z * sample.aspect }))
  const fingers = [
    { pip: 2.2, dip: 2.1, reach: 0.7, extended: false, curled: false },
    ...Array.from({ length: 3 }, () => ({ pip: 1.5, dip: 1.5, reach: 0.4, extended: false, curled: true })),
  ]
  assert(isFingerHeart(screen, fingers, {
    facing: 0.86, pinch: 0.3, screenPinch: 0.128, worldPinch: 0.374,
    thumbBend: 2.3, thumbReach: 0.688, palmSpan: 0.3343,
  }))
})

test('one brief classification miss does not restart heart confirmation', () => {
  const { controller, actions } = setup()
  feed(controller, 0, 500, t => hand(t > 120 && t < 170 ? 'move' : 'heart'))
  assert.deepEqual(actions, ['heart'])
})

test('a held pinch fires once and needs a real release before another photo', () => {
  const { controller, actions } = setup()
  feed(controller, 0, 1400, t => t > 500 && t < 570 ? null : hand('pinch'))
  assert.deepEqual(actions, ['photo'])
  feed(controller, 1450, 1750, () => hand('move'))
  feed(controller, 1800, 2200, () => hand('pinch'))
  assert.deepEqual(actions, ['photo', 'photo'])
})

test('pose confirmation takes the same time at different capture rates', () => {
  const times = []
  for (const fps of [15, 24, 30]) {
    const { controller, actions } = setup()
    let firedAt
    for (let t = 0; t < 500; t += 1000 / fps) {
      controller.update(hand('fist'), t)
      if (actions.length) { firedAt = t; break }
    }
    assert(firedAt >= 110 && firedAt < 180)
    times.push(firedAt)
  }
  assert(Math.max(...times) - Math.min(...times) < 40)
})

test('slow deliberate movement survives filtering and is consistent at 15/30 fps', () => {
  const speeds = []
  for (const fps of [15, 30]) {
    const { controller, motions } = setup()
    feed(controller, 0, 1600, t => hand('move', 0.4 + 0.08 * t / 1000), fps)
    const final = motions.at(-1).velocityX
    assert(final > 0.055 && final < 0.085, `fps ${fps}: ${final}`)
    speeds.push(final)
  }
  assert(Math.abs(speeds[0] - speeds[1]) < 0.008)
})

test('stationary landmark jitter produces no swipes and very little rotation', () => {
  const { controller, motions, actions } = setup()
  let i = 0
  feed(controller, 0, 2000, () => hand('open', 0.5 + (++i % 2 ? 0.002 : -0.002)))
  assert(!actions.includes('dismiss-photo'))
  assert(Math.max(...motions.map(m => Math.abs(m.velocityX))) < 0.025)
})

test('left and right palm sweeps rotate in opposite directions and dismiss photos', () => {
  for (const direction of [-1, 1]) {
    const { controller, motions, actions } = setup()
    feed(controller, 0, 400, t => hand('open', 0.5 + direction * t * 0.00065))
    assert(actions.includes('dismiss-photo'), `direction ${direction}`)
    assert(!actions.includes('burst'), 'a moving open palm must not change scene mode')
    assert.equal(Math.sign(motions.at(-1).velocityX), direction)
    feed(controller, 450, 550, () => hand('open', 0.5 + direction * 0.26))
    assert(!actions.includes('burst'), 'closing a photo must not immediately switch modes')
    feed(controller, 583, 1200, () => hand('open', 0.5 + direction * 0.26))
    assert(actions.includes('burst'), 'holding an open palm after a wave must become responsive again')
  }
})

test('a gentle slow rotation does not dismiss photos', () => {
  const { controller, actions } = setup()
  feed(controller, 0, 1500, t => hand('open', 0.4 + t * 0.00008))
  assert(!actions.includes('dismiss-photo'))
})

test('a short tracking gap preserves zoom; long gaps rebase without a rotation jump', () => {
  const { controller, motions } = setup()
  feed(controller, 0, 300, () => hand('move', 0.5, 0.2))
  feed(controller, 333, 533, () => hand('move', 0.5, 0.25))
  const zoom = motions.at(-1).zoomScale
  controller.update(null, 566)
  assert.equal(motions.at(-1).zoomScale, zoom)
  controller.update(hand('move', 0.7, 0.25), 600)
  assert.equal(motions.at(-1).velocityX, 0)
  assert(motions.at(-1).zoomScale > 1.15)
  controller.update(null, 900)
  assert.equal(motions.at(-1).zoomScale, null)
  controller.update(hand('move', 0.2, 0.1), 933)
  assert.deepEqual(motions.at(-1), { velocityX: 0, zoomScale: 1 })
})

test('isolated false detections and out-of-order results do not trigger actions', () => {
  const { controller, actions } = setup()
  feed(controller, 0, 500, t => hand(t > 150 && t < 200 ? 'heart' : 'move'))
  controller.update(hand('heart'), 100)
  assert.deepEqual(actions, [])
})
