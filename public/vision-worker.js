let landmarker
let canvas, context, probe, probeContext
let exposure = 1
let frameNumber = 0

function prepare(frame) {
  // MediaPipe resizes its input internally; a smaller source saves canvas/filter work.
  const scale = Math.min(1, 480 / Math.max(frame.width, frame.height))
  const width = Math.max(1, Math.round(frame.width * scale))
  const height = Math.max(1, Math.round(frame.height * scale))
  if (!canvas || canvas.width !== width || canvas.height !== height) {
    canvas = new OffscreenCanvas(width, height)
    context = canvas.getContext('2d', { willReadFrequently: true })
    probe = new OffscreenCanvas(32, 32)
    probeContext = probe.getContext('2d', { willReadFrequently: true })
  }
  // Exposure changes slowly: avoid a synchronous pixel read on every inference.
  if (frameNumber++ % 8 === 0) {
    probeContext.drawImage(frame, 0, 0, 32, 32)
    const pixels = probeContext.getImageData(0, 0, 32, 32).data
    let sum = 0
    for (let i = 0; i < pixels.length; i += 4) {
      sum += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
    }
    const average = sum / (pixels.length / 4)
    exposure = average < 50 ? 1.7 : average < 80 ? 1.45 : average < 110 ? 1.2 : 1
  }
  // Under normal lighting use the bitmap directly; no full-frame copy is needed.
  if (exposure === 1) return frame
  context.filter = `brightness(${exposure}) contrast(1.06) saturate(.95)`
  context.drawImage(frame, 0, 0, width, height)
  context.filter = 'none'
  return canvas
}

self.onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      const { HandLandmarker } = await import(data.module)
      landmarker = await HandLandmarker.createFromOptions(data.wasm, data.options)
      self.postMessage({ type: 'ready' })
    } catch (error) {
      self.postMessage({ type: 'error', message: String(error) })
    }
  }
  if (data.type === 'frame') {
    try {
      const result = landmarker.detectForVideo(prepare(data.frame), data.time)
      self.postMessage({ type: 'result', result, time: data.time, aspect: data.aspect })
    } catch (error) {
      self.postMessage({ type: 'error', message: String(error) })
    } finally {
      data.frame.close()
    }
  }
}
