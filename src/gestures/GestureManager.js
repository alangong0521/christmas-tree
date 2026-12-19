import moduleURL from '../../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs?url'
import simdLoader from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url'
import simdBinary from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url'
import basicLoader from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js?url'
import basicBinary from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm?url'
import { analyzeHand } from './landmarks.js'

const absolute = path => new URL(path, location.href).href
const asset = path => absolute(import.meta.env.BASE_URL + path)

const constraints = {
  video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } },
  audio: false,
}

const friendlyErrors = {
  NotAllowedError: '摄像头权限被拒绝，可直接使用鼠标与底部按钮操作。',
  NotFoundError: '未检测到摄像头设备，可使用鼠标操作。',
  NotReadableError: '摄像头可能正在被其他程序占用。',
  SecurityError: '摄像头需要在 localhost 或 HTTPS 环境下使用。',
}

export class GestureManager {
  constructor(video, callbacks) {
    this.video = video
    this.cb = callbacks
    this.generation = 0
    this.active = false
    this.status = 'off'
    this.worker = null
    this.model = null
    this.stream = null
    this.busy = false
    this.frameId = undefined
    this.lastSubmit = -Infinity
    this.lastVideoTime = -1

    // Debounce / motion state
    this.hold = { kind: null, since: 0 }
    this.lastPinchAt = 0
    this.wasPinching = false
    this.prevX = null
    this.baseSpan = null
  }

  async start() {
    if (this.status === 'on' || this.status === 'loading') return
    const session = ++this.generation
    this.notify('loading', '正在启动摄像头…')

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new DOMException('Camera unavailable', 'SecurityError')
      }
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      if (session !== this.generation) {
        stream.getTracks().forEach(t => t.stop())
        return
      }
      this.stream = stream
      this.video.srcObject = stream
      await this.video.play()
      if (session !== this.generation) return

      this.notify('loading', '正在载入手势识别模型…')
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
      const simd = await FilesetResolver.isSimdSupported()
      if (session !== this.generation) return

      const wasm = {
        wasmLoaderPath: absolute(simd ? simdLoader : basicLoader),
        wasmBinaryPath: absolute(simd ? simdBinary : basicBinary),
      }
      const options = {
        baseOptions: { modelAssetPath: asset('models/hand_landmarker.task'), delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.50,
        minHandPresenceConfidence: 0.50,
        minTrackingConfidence: 0.46,
      }

      if (typeof OffscreenCanvas === 'function' && typeof createImageBitmap === 'function') {
        try {
          await this.startWorker(session, wasm, options)
        } catch {
          if (session !== this.generation) return
          this.worker?.terminate()
          this.worker = null
        }
      }
      if (session !== this.generation) return

      if (!this.worker) {
        const model = await HandLandmarker.createFromOptions(wasm, options)
        if (session !== this.generation) {
          model.close()
          return
        }
        this.model = model
      }

      this.active = true
      this.prevX = null
      this.baseSpan = null
      this.notify('on', '手势已开启 · 握拳/张掌/比心/捏合')
      this.schedule(session)
    } catch (error) {
      if (session === this.generation) {
        this.fail(friendlyErrors[error?.name] || '手势识别启动失败，可继续使用鼠标控制。')
      }
    }
  }

  startWorker(session, wasm, options) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(asset('vision-worker.js'))
      this.worker = worker
      const timeout = setTimeout(() => reject(new Error('Worker init timeout')), 18000)
      worker.onerror = () => {
        clearTimeout(timeout)
        reject(new Error('Worker error'))
      }
      worker.onmessage = ({ data }) => {
        if (session !== this.generation) return
        if (data.type === 'ready') {
          clearTimeout(timeout)
          resolve()
        } else if (data.type === 'result') {
          this.busy = false
          if (this.active && !document.hidden) {
            this.handleHand(analyzeHand(data.result, data.aspect), data.time)
          }
        } else if (data.type === 'error') {
          clearTimeout(timeout)
          if (this.active) this.fail('手势推理中断，请重新开启。')
          else reject(new Error(data.message))
        }
      }
      worker.postMessage({ type: 'init', module: absolute(moduleURL), wasm, options })
    })
  }

  schedule(session) {
    if (!this.active || session !== this.generation || this.frameId !== undefined) return
    const tick = now => {
      this.frameId = undefined
      if (!this.active || session !== this.generation) return
      this.schedule(session)
      const videoTime = this.video.currentTime
      if (this.busy || now - this.lastSubmit < (this.worker ? 66 : 110) || videoTime === this.lastVideoTime || this.video.readyState < 2) {
        return
      }
      this.lastSubmit = now
      this.lastVideoTime = videoTime
      this.submit(now, session)
    }
    this.frameId = requestAnimationFrame(tick)
  }

  async submit(now, session) {
    const aspect = (this.video.videoWidth || 640) / Math.max(1, this.video.videoHeight || 480)
    if (this.worker) {
      this.busy = true
      try {
        const frame = await createImageBitmap(this.video)
        if (!this.active || session !== this.generation) {
          frame.close()
          return
        }
        this.worker.postMessage({ type: 'frame', frame, time: now, aspect }, [frame])
      } catch {
        this.busy = false
      }
    } else if (this.model) {
      const result = this.model.detectForVideo(this.video, now)
      this.handleHand(analyzeHand(result, aspect), now)
    }
  }

  handleHand(hand, now) {
    if (!hand) {
      this.prevX = null
      this.hold = { kind: null, since: 0 }
      this.cb.onMotion?.({ deltaX: 0, zoomScale: null })
      this.cb.onGestureLabel?.('等待手势进入画面…')
      return
    }

    // Palm motion: horizontal rotation + depth zoom
    if (this.baseSpan === null && hand.span > 0.08) {
      this.baseSpan = hand.span
    }
    const deltaX = this.prevX === null ? 0 : hand.x - this.prevX
    this.prevX = hand.x
    const zoomScale = this.baseSpan ? Math.max(0.65, Math.min(1.85, hand.span / this.baseSpan)) : null
    this.cb.onMotion?.({ deltaX: Math.abs(deltaX) > 0.004 ? deltaX : 0, zoomScale })

    // Classify pose with brief stability hold
    const kind = hand.heart ? 'heart' : hand.fist ? 'fist' : hand.open ? 'open' : hand.pinchContact ? 'pinch' : 'move'
    if (kind !== this.hold.kind) {
      this.hold = { kind, since: now }
    }
    const heldMs = now - this.hold.since

    if (kind === 'heart' && heldMs > 320) {
      this.cb.onGestureLabel?.('比心 · 凝聚 3D 爱心')
      this.cb.onAction?.('heart')
    } else if (kind === 'fist' && heldMs > 260) {
      this.cb.onGestureLabel?.('握拳 · 聚合圣诞树')
      this.cb.onAction?.('tree')
    } else if (kind === 'open' && heldMs > 260) {
      this.cb.onGestureLabel?.('张掌 · 绽放星光')
      this.cb.onAction?.('burst')
    } else if (kind === 'pinch' && heldMs > 260 && !this.wasPinching && now - this.lastPinchAt > 1400) {
      this.wasPinching = true
      this.lastPinchAt = now
      this.cb.onGestureLabel?.('捏合 · 召唤回忆照片')
      this.cb.onAction?.('photo')
    } else if (kind === 'move') {
      this.cb.onGestureLabel?.('移动手掌 · 旋转与缩放')
    }

    if (kind !== 'pinch') {
      this.wasPinching = false
    }
  }

  fail(message) {
    this.stop(false)
    this.notify('error', message)
  }

  stop(emitOff = true) {
    this.generation++
    this.active = false
    this.busy = false
    if (this.frameId !== undefined) {
      cancelAnimationFrame(this.frameId)
      this.frameId = undefined
    }
    this.worker?.terminate()
    this.worker = null
    this.model?.close()
    this.model = null
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop())
      this.stream = null
    }
    if (this.video) this.video.srcObject = null
    this.cb.onMotion?.({ deltaX: 0, zoomScale: null })
    if (emitOff) this.notify('off', '手势控制未开启')
  }

  notify(status, message) {
    this.status = status
    this.cb.onStatus?.(status, message)
  }
}
