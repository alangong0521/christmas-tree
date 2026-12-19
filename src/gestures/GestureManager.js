import moduleURL from '../../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs?url'
import simdLoader from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url'
import simdBinary from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url'
import basicLoader from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js?url'
import basicBinary from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm?url'
import { analyzeHand } from './landmarks.js'
import { HandController } from './HandController.js'

const absolute = path => new URL(path, location.href).href
const asset = path => absolute(import.meta.env.BASE_URL + path)

const constraints = {
  video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } },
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
    this.videoFrameCallback = false
    this.inferenceMs = 0
    this.controller = new HandController(callbacks)
    this.onVisibilityChange = () => {
      this.controller.reset()
      this.cb.onMotion?.({ velocityX: 0, zoomScale: null })
    }
  }

  async start() {
    if (this.status === 'on' || this.status === 'loading') return
    const session = ++this.generation
    this.status = 'loading'
    this.controller.reset()
    this.lastSubmit = -Infinity
    this.lastVideoTime = -1
    this.inferenceMs = 0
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
      document.addEventListener('visibilitychange', this.onVisibilityChange)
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
          const age = performance.now() - data.time
          this.inferenceMs += (age - this.inferenceMs) * 0.2
          if (this.active && !document.hidden && age < 250) {
            this.handleHand(analyzeHand(data.result, data.aspect), data.time)
          } else if (this.active) {
            this.handleHand(null, performance.now())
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
    const tick = (now, metadata) => {
      this.frameId = undefined
      if (!this.active || session !== this.generation) return
      this.schedule(session)
      if (document.hidden) return
      const videoTime = metadata?.mediaTime ?? this.video.currentTime
      // Keep only one inference in flight and adapt the main-thread fallback to its cost.
      const interval = this.worker ? 1000 / 30 - 2 : Math.max(50, this.inferenceMs * 2)
      if (this.busy || now - this.lastSubmit < interval || videoTime === this.lastVideoTime || this.video.readyState < 2) {
        return
      }
      this.lastSubmit = now
      this.lastVideoTime = videoTime
      this.submit(now, session)
    }
    this.videoFrameCallback = typeof this.video.requestVideoFrameCallback === 'function'
    this.frameId = this.videoFrameCallback ? this.video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick)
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
      try {
        const started = performance.now()
        const result = this.model.detectForVideo(this.video, now)
        this.inferenceMs += (performance.now() - started - this.inferenceMs) * 0.2
        this.handleHand(analyzeHand(result, aspect), now)
      } catch {
        this.fail('手势推理中断，请重新开启。')
      }
    }
  }

  handleHand(hand, now) {
    this.controller.update(hand, now)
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
      if (this.videoFrameCallback) this.video.cancelVideoFrameCallback(this.frameId)
      else cancelAnimationFrame(this.frameId)
      this.frameId = undefined
    }
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.worker?.terminate()
    this.worker = null
    this.model?.close()
    this.model = null
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop())
      this.stream = null
    }
    if (this.video) this.video.srcObject = null
    this.controller.reset()
    this.cb.onMotion?.({ velocityX: 0, zoomScale: null })
    if (emitOff) this.notify('off', '手势控制未开启')
  }

  notify(status, message) {
    this.status = status
    this.cb.onStatus?.(status, message)
  }
}
