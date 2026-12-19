import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { Pass } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { makeSky, makeMeteors, makeSnowfall } from './sky.js'
import { makeTree, startY } from './tree.js'
import { makeGallery } from './gallery.js'
import { seeded, TAU } from './random.js'

class WorldPass extends Pass {
  constructor(sky, scene, camera) {
    super()
    this.sky = sky
    this.scene = scene
    this.camera = camera
    this.needsSwap = false
  }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer)
    renderer.clear()
    renderer.render(this.sky.scene, this.sky.camera)
    renderer.clearDepth()
    renderer.render(this.scene, this.camera)
  }
}

function makeGround() {
  const group = new T.Group()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(128, 128, 10, 128, 128, 128)
  gradient.addColorStop(0, 'rgba(255,176,88,0.50)')
  gradient.addColorStop(0.24, 'rgba(219,142,78,0.36)')
  gradient.addColorStop(0.50, 'rgba(144,103,78,0.26)')
  gradient.addColorStop(0.75, 'rgba(114,103,92,0.10)')
  gradient.addColorStop(1, 'rgba(20,20,20,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 256)

  const rng = seeded(1818)
  for (let i = 0; i < 4200; i++) {
    const a = rng() * TAU
    const r = Math.sqrt(rng()) * 124
    const s = 0.2 + rng() * 1.75
    ctx.fillStyle = i % 5
      ? `rgba(255,224,163,${(1 - r / 124) * 0.29})`
      : `rgba(10,25,46,${(1 - r / 124) * 0.24})`
    ctx.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, s, s * 0.83)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const glowMat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
  const glow = new T.Mesh(new T.PlaneGeometry(26, 22), glowMat)
  glow.rotation.x = -Math.PI / 2
  glow.position.y = startY - 0.42
  glow.renderOrder = -4
  group.add(glow)

  const ringMaterial = new T.MeshBasicMaterial({
    color: '#ebb278',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
  })
  const ring = new T.Mesh(new T.RingGeometry(6.51, 6.55, 128), ringMaterial)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = startY - 0.405
  ring.renderOrder = -3
  group.add(ring)
  return { group, glowMat, ringMaterial }
}

export function createWorld(container, { lite = false, config, getAudioLevel, onModeChange, onFocusChange }) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new T.WebGLRenderer({
    alpha: false,
    antialias: lite,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  })
  renderer.autoClear = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.domElement.setAttribute('role', 'img')
  renderer.domElement.setAttribute('aria-label', '极光与星雪中的三维圣诞树，拖动旋转，滚轮缩放，长按绽放星光')
  container.append(renderer.domElement)

  const scene = new T.Scene()
  scene.fog = new T.Fog('#142b3b', 38, 76)
  const camera = new T.PerspectiveCamera(40, 1, 0.3, 160)
  let initialPosition = false

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enablePan = false
  controls.enableDamping = !reduce
  controls.dampingFactor = 0.085
  controls.minDistance = 10
  controls.maxDistance = 46
  controls.minPolarAngle = 0.52
  controls.maxPolarAngle = Math.PI * 0.56
  controls.target.set(0, 0.78, 0)

  const sky = makeSky(lite, config)
  const tree = makeTree(lite, config)
  const gallery = makeGallery(renderer)
  tree.root.add(gallery.root)
  const snow = makeSnowfall(lite)
  snow.setDensity(config.snowDensity ?? 1)
  const meteors = makeMeteors()
  const ground = makeGround()
  scene.add(tree.root, snow.object, meteors.object, ground.group)

  scene.add(new T.HemisphereLight('#b0e2f4', '#323b36', 1.24))
  const cool = new T.DirectionalLight('#a0dfff', 1.92)
  cool.position.set(-8, 6, -6)
  const warm = new T.DirectionalLight('#ffe1a6', 1.90)
  warm.position.set(6, 5, 9)
  const rim = new T.DirectionalLight('#69cba3', 0.80)
  rim.position.set(-6, 3, 7)
  scene.add(cool, warm, rim)

  const generator = new T.PMREMGenerator(renderer)
  const studio = new RoomEnvironment()
  const environment = generator.fromScene(studio, 0.032)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.40
  studio.dispose()
  generator.dispose()

  const worldPass = new WorldPass(sky, scene, camera)
  const composer = lite ? null : new EffectComposer(renderer)
  const bloom = lite ? null : new UnrealBloomPass(new T.Vector2(1, 1), 0.32, 0.48, 0.58)
  const output = lite ? null : new OutputPass()
  if (composer) {
    composer.addPass(worldPass)
    composer.addPass(bloom)
    composer.addPass(output)
  }

  let currentConfig = { ...config }
  let mode = 'tree' // 'tree' | 'burst' | 'heart'
  let holdBurst = false
  let spread = 0
  let heart = 0
  let level = 0
  let time = 0
  let prev = null
  let frameId = 0
  let pixels = 1
  let burstScale = 1
  let disposed = false
  let gestureSpin = 0
  let gestureSpinTarget = 0
  let gestureMotionAt = -Infinity
  let gestureZoomTarget = null
  let gestureZoomBase = null
  const gestureOffset = new T.Vector3()

  // Pointer interactions: click picks photo, hold (>260ms without drag) triggers temporary starlight burst
  const surface = renderer.domElement
  let pointerDown = null
  let holdTimer = null

  const toNdc = event => {
    const rect = surface.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
      y: 1 - ((event.clientY - rect.top) / rect.height) * 2,
    }
  }

  const onPointerDown = event => {
    if (event.button !== 0) return
    pointerDown = { x: event.clientX, y: event.clientY, time: performance.now(), moved: false }
    clearTimeout(holdTimer)
    holdTimer = setTimeout(() => {
      if (pointerDown && !pointerDown.moved && mode === 'tree') {
        holdBurst = true
      }
    }, 260)
  }

  const onPointerMove = event => {
    const ndc = toNdc(event)
    if (pointerDown) {
      if (Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 8) {
        pointerDown.moved = true
        clearTimeout(holdTimer)
      }
    } else {
      const hit = gallery.hoverCheck(camera, ndc.x, ndc.y)
      surface.style.cursor = hit ? 'pointer' : 'grab'
    }
  }

  const onPointerUp = event => {
    clearTimeout(holdTimer)
    if (holdBurst) {
      holdBurst = false
      pointerDown = null
      return
    }
    if (pointerDown && !pointerDown.moved && performance.now() - pointerDown.time < 320) {
      const ndc = toNdc(event)
      const picked = gallery.pick(camera, ndc.x, ndc.y)
      if (picked && onFocusChange) {
        onFocusChange(picked.toggledOff ? null : picked.name)
      }
    }
    pointerDown = null
  }

  surface.addEventListener('pointerdown', onPointerDown)
  surface.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)

  function resize() {
    const w = container.clientWidth
    const h = container.clientHeight
    if (!w || !h) return
    const mobile = w < 760
    const ratio = w / h
    burstScale = T.MathUtils.clamp(ratio * 0.82, 0.45, 1)
    pixels = Math.min(lite ? 1 : 1.45, window.devicePixelRatio || 1)
    renderer.setPixelRatio(pixels)
    renderer.setSize(w, h, false)
    if (composer) {
      composer.setPixelRatio(pixels)
      composer.setSize(w, h)
    }
    sky.resize(w, h)
    camera.aspect = ratio
    scene.fog.near = mobile ? 46 : 38
    if (!initialPosition) {
      camera.position.set(0, 3.4, mobile ? Math.min(44, Math.max(39, 19.7 / ratio)) : 29.5)
      camera.lookAt(controls.target)
      initialPosition = true
    }
    camera.setViewOffset(w, h, mobile ? 0 : -w * 0.06, mobile ? h * 0.07 : -h * 0.005, w, h)
    camera.updateProjectionMatrix()
    controls.update()
  }

  const observer = new ResizeObserver(resize)
  observer.observe(container)
  resize()

  function setMode(nextMode) {
    if (nextMode !== 'tree' && nextMode !== 'burst' && nextMode !== 'heart') return
    mode = nextMode
    if (mode !== 'tree') {
      // keep photo clear or let user summon freely
    }
    onModeChange?.(mode)
  }

  function tick(now) {
    if (disposed) return
    frameId = requestAnimationFrame(tick)
    const dt = prev === null ? 1 / 60 : Math.min(0.14, Math.max(0, (now - prev) / 1000))
    prev = now
    if (!reduce) time += dt

    // Smooth gesture zoom if active
    if (gestureZoomTarget !== null) {
      const offset = gestureOffset.copy(camera.position).sub(controls.target)
      const currentDist = offset.length()
      const nextDist = T.MathUtils.damp(currentDist, gestureZoomTarget, 8, dt)
      offset.setLength(nextDist)
      camera.position.copy(controls.target).add(offset)
    }

    controls.update()

    const wantBurst = mode === 'burst' || holdBurst
    const wantHeart = mode === 'heart'
    spread = T.MathUtils.damp(spread, wantBurst ? 1 : 0, wantBurst ? 5.2 : 4.6, dt)
    if (wantBurst && spread > 0.998) spread = 1
    if (!wantBurst && spread < 0.0008) spread = 0

    heart = T.MathUtils.damp(heart, wantHeart ? 1 : 0, wantHeart ? 3.8 : 4.2, dt)
    if (wantHeart && heart > 0.998) heart = 1
    if (!wantHeart && heart < 0.0008) heart = 0

    const rawAudio = getAudioLevel ? getAudioLevel() : 0
    level = T.MathUtils.damp(level, rawAudio, 6.5, dt)
    if (now - gestureMotionAt > 180) gestureSpinTarget = 0
    gestureSpin = T.MathUtils.damp(gestureSpin, gestureSpinTarget, 14, dt)

    tree.frame({
      time,
      dt,
      spread,
      heart,
      burstScale,
      audio: level,
      pixels,
      reduce,
      spinBoost: gestureSpin,
    })

    snow.update(time, pixels)
    meteors.update(time, currentConfig.meteors)
    sky.uniforms.time.value = time

    // Ground glow softly fades during 3D Heart
    const groundVis = 1 - heart * 0.85
    ground.glowMat.opacity = groundVis
    ground.ringMaterial.opacity = (0.18 + Math.sin(time * 0.8) * 0.045) * groundVis

    gallery.frame(camera, time, dt, spread, heart)

    if (composer) {
      composer.render(dt)
    } else {
      worldPass.renderToScreen = true
      worldPass.render(renderer, null, null)
    }
  }

  frameId = requestAnimationFrame(tick)

  return {
    setMode,
    getMode: () => mode,
    updateConfig(next) {
      currentConfig = { ...next }
      sky.applyConfig(currentConfig)
      tree.update(currentConfig)
      snow.setDensity(currentConfig.snowDensity ?? 1)
    },
    setPhotos(items) {
      gallery.update(items)
    },
    focusPhoto(id) {
      const name = gallery.focus(id, 0)
      onFocusChange?.(name)
    },
    summonNextPhoto(sec = 5.5) {
      const name = gallery.summonNext(sec)
      onFocusChange?.(name)
      return name
    },
    clearPhotoFocus() {
      gallery.clearFocus()
      onFocusChange?.(null)
    },
    applyGestureMotion({ velocityX = 0, zoomScale = null }) {
      // Rotate the shared tree root: foliage, burst particles, heart and photos move together.
      gestureSpinTarget = T.MathUtils.clamp(velocityX * 4.8, -4.5, 4.5)
      gestureMotionAt = performance.now()
      if (zoomScale !== null) {
        gestureZoomBase ??= camera.position.distanceTo(controls.target) * zoomScale
        gestureZoomTarget = T.MathUtils.clamp(gestureZoomBase / zoomScale, 13, 44)
      } else {
        gestureZoomTarget = null
        gestureZoomBase = null
      }
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(frameId)
      clearTimeout(holdTimer)
      observer.disconnect()
      controls.dispose()
      surface.removeEventListener('pointerdown', onPointerDown)
      surface.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      gallery.dispose()
      sky.dispose()
      snow.dispose()
      meteors.dispose()
      environment.dispose()
      scene.traverse(obj => {
        obj.geometry?.dispose()
        obj.material?.map?.dispose()
        obj.material?.dispose()
      })
      bloom?.dispose()
      output?.dispose()
      composer?.dispose()
      renderer.dispose()
      surface.remove()
    },
  }
}
