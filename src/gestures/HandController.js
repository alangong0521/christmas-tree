const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const blend = (dt, tau) => 1 - Math.exp(-dt / tau)
const poses = ['heart', 'fist', 'open', 'pinch']
const actions = { heart: 'heart', fist: 'tree', open: 'burst', pinch: 'photo' }
const labels = {
  heart: '比心 · 凝聚 3D 爱心',
  fist: '握拳 · 聚合圣诞树',
  open: '张掌 · 绽放星光',
  pinch: '捏合 · 召唤回忆照片',
  move: '移动手掌 · 旋转与缩放',
}

// Use elapsed time rather than frame counts: response stays consistent at 15–30 fps.
export class HandController {
  constructor(callbacks = {}) {
    this.cb = callbacks
    this.reset()
  }

  reset() {
    this.lastTime = null
    this.lastSeen = null
    this.missing = true
    this.x = null
    this.span = null
    this.baseSpan = null
    this.velocity = 0
    this.zoom = null
    this.evidence = Object.fromEntries(poses.map(kind => [kind, 0]))
    this.latched = null
    this.releaseSince = null
    this.lastPhoto = -Infinity
    this.swipePoints = []
    this.lastSwipe = -Infinity
    this.openSuppressedUntil = -Infinity
    this.label = null
  }

  setLabel(label) {
    if (label !== this.label) {
      this.label = label
      this.cb.onGestureLabel?.(label)
    }
  }

  update(hand, now) {
    if (this.lastTime !== null && now <= this.lastTime) return
    const dt = this.lastTime === null ? 0 : Math.min(80, now - this.lastTime)
    this.lastTime = now

    if (!hand) {
      this.missing = true
      this.swipePoints = []
      this.velocity = 0
      for (const kind of poses) this.evidence[kind] = Math.max(0, this.evidence[kind] - dt)
      // A missed detection should stop rotation without snapping zoom or rearming a pinch.
      if (this.lastSeen === null || now - this.lastSeen > 180) {
        this.x = this.span = this.baseSpan = this.zoom = null
        this.latched = null
        this.releaseSince = null
        for (const kind of poses) this.evidence[kind] = 0
        this.setLabel('等待手势进入画面…')
      }
      this.cb.onMotion?.({ velocityX: 0, zoomScale: this.zoom })
      return
    }

    // Rebase after a long gap even if no empty detection was delivered in between.
    if (this.lastSeen !== null && now - this.lastSeen > 180) {
      this.x = this.span = this.baseSpan = this.zoom = null
      this.velocity = 0
      this.latched = null
      this.releaseSince = null
      for (const kind of poses) this.evidence[kind] = 0
      this.cb.onMotion?.({ velocityX: 0, zoomScale: null })
      this.swipePoints = []
    }

    const reacquired = this.missing || this.x === null
    this.lastSeen = now
    this.missing = false
    if (reacquired) {
      this.x = hand.x
      this.velocity = 0
    } else if (dt > 0) {
      const speed = Math.abs(hand.x - this.x) / (dt / 1000)
      // Strong filtering while still, faster following during intentional motion.
      const nextX = this.x + (hand.x - this.x) * blend(dt, 65 / (1 + speed * 4))
      const velocity = clamp((nextX - this.x) / (dt / 1000), -2.8, 2.8)
      this.velocity += (velocity - this.velocity) * blend(dt, 55)
      this.x = nextX
    }

    if (hand.span > 0.04) {
      this.span = this.span === null ? hand.span : this.span + (hand.span - this.span) * blend(dt, 100)
      this.baseSpan ??= this.span
      this.zoom = clamp(this.span / this.baseSpan, 0.65, 1.85)
    }
    // A continuous dead zone avoids the old hard cutoff that discarded slow movement.
    const velocityX = Math.sign(this.velocity) * Math.max(0, Math.abs(this.velocity) - 0.012)
    this.cb.onMotion?.({ velocityX, zoomScale: this.zoom })

    const kind = hand.heart ? 'heart' : hand.fist ? 'fist' : hand.open ? 'open' : hand.pinchContact ? 'pinch' : 'move'
    // A deliberate palm sweep dismisses a focused photo in either direction.
    // Measure displacement as well as speed so landmark jitter cannot close it.
    if (hand.palmOpen || hand.open) {
      this.swipePoints.push({ x: this.x, time: now })
      this.swipePoints = this.swipePoints.filter(point => now - point.time <= 360)
      const first = this.swipePoints[0]
      const duration = now - first.time
      const distance = this.x - first.x
      let travel = 0
      for (let i = 1; i < this.swipePoints.length; i++) {
        travel += Math.abs(this.swipePoints[i].x - this.swipePoints[i - 1].x)
      }
      if (duration >= 70 && Math.abs(distance) > 0.085 && Math.abs(distance) / (duration / 1000) > 0.28 &&
          Math.abs(distance) / Math.max(0.001, travel) > 0.8 && now - this.lastSwipe > 700) {
        this.lastSwipe = now
        this.cb.onAction?.('dismiss-photo')
        this.swipePoints = []
        this.latched = null
        this.openSuppressedUntil = now + 450
        this.releaseSince = null
      }
    } else {
      this.swipePoints = []
    }
    // Moving an open palm means rotate/wave, not switch a heart back into a burst.
    if (kind === 'open' && (Math.abs(this.velocity) > 0.14 || now < this.openSuppressedUntil)) {
      for (const pose of poses) this.evidence[pose] = Math.max(0, this.evidence[pose] - dt)
      this.setLabel('移动手掌 · 旋转与缩放')
      return
    }
    const poseDt = reacquired ? 0 : dt
    for (const pose of poses) {
      this.evidence[pose] = clamp(this.evidence[pose] + (pose === kind ? poseDt : -poseDt * 1.5), 0, 240)
    }

    if (kind === this.latched) {
      this.releaseSince = null
    } else {
      this.releaseSince ??= now
      if (now - this.releaseSince >= 160) this.latched = null
    }

    const threshold = kind === 'heart' ? 190 : kind === 'pinch' ? 170 : 110
    if (kind !== 'move' && this.evidence[kind] >= threshold) {
      this.setLabel(labels[kind])
      if (kind !== this.latched && (kind !== 'pinch' || now - this.lastPhoto >= 850)) {
        this.latched = kind
        this.releaseSince = null
        if (kind === 'pinch') this.lastPhoto = now
        this.cb.onAction?.(actions[kind])
      }
    } else if (kind === 'move') {
      this.setLabel(labels.move)
    }
  }
}
