import * as T from 'three'
import { AURORA_THEMES } from '../config.js'
import { seeded, TAU } from './random.js'

const screenVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`

const skyFragment = `
  uniform float time;
  uniform float aspect;
  uniform float mobile;
  uniform float lightweight;
  uniform float intensity;
  uniform vec3 uAuroraLow;
  uniform vec3 uAuroraHigh;
  uniform vec3 uAuroraAccent;
  uniform vec3 uSkyBottom;
  uniform vec3 uSkyTop;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float clouds(vec2 p) {
    return 0.54 * noise(p) + 0.25 * noise(p * 2.1) + 0.12 * noise(p * 4.2) + 0.06 * noise(p * 8.4);
  }

  vec3 curtain(vec2 p, float id) {
    float x = p.x;
    float arc = 0.69 + id * 0.115 + 0.113 * sin(x * 2.3 + id * 1.26 + time * 0.075)
      + 0.065 * sin(x * 5.5 + id * 2.4 - time * 0.088)
      + 0.036 * sin(x * 10.8 + id * 0.8 + time * 0.11);
    float height = p.y - arc;
    float folds = x + 0.038 * sin(10.0 * x + time * 0.16 + id * 2.0) + 0.018 * sin(p.y * 5.0 + x * 14.0);
    float ribs = pow(0.15 + 0.85 * noise(vec2(folds * 75.0, id * 5.3)), 1.6);
    float fine = noise(vec2(folds * 220.0, p.y * 8.0 + time * 0.1));
    float vein = sin(folds * 63.0 + id * 7.0) * 0.5 + 0.5;
    float band = exp(-abs(height) * 56.0);
    float rays = smoothstep(-0.035, 0.025, height) * exp(-max(height, 0.0) * 7.5);
    float envelope = smoothstep(-0.85, -0.45, x) * (1.0 - smoothstep(0.55, 1.18, x));
    float variation = 0.28 + 0.72 * clouds(vec2(x * 8.0 + id * 9.0, time * 0.15));
    vec3 primary = mix(uAuroraLow, uAuroraHigh, pow(band, 1.5));
    vec3 shade = mix(primary, uAuroraAccent, smoothstep(0.025, 0.17, height) * (0.55 + 0.42 * sin(x * 4.0 + id) * sin(x * 4.0 + id)));
    vec3 glow = uAuroraLow * 0.26 * exp(-abs(height) * 16.0);
    return (shade * (band * (0.45 + 0.33 * fine) + rays * (0.17 + 1.9 * ribs * mix(0.4, 1.0, vein))) + glow)
      * variation * envelope * (1.0 - id * 0.16);
  }

  float starfield(vec2 p, float grids, float cutoff) {
    vec2 g = p * grids, cell = floor(g), f = fract(g) - 0.5;
    float h = hash(cell + grids);
    vec2 s = vec2(hash(cell + 56.0), hash(cell - 22.0)) - 0.5;
    float d = length(f - s * 0.70);
    return smoothstep(cutoff, 1.0, h)
      * (exp(-d * d * 820.0) + 0.19 * exp(-d * d * 115.0))
      * (0.80 + 0.20 * sin(time * 0.75 + h * 110.0));
  }

  void main() {
    vec2 uv = vUv;
    vec2 p = vec2((uv.x - 0.5) * mix(clamp(aspect, 0.82, 2.1), 1.30, mobile), uv.y);
    vec3 c = mix(uSkyBottom, uSkyTop, smoothstep(0.13, 0.96, uv.y));
    c += uAuroraAccent * 0.095 * exp(-length((uv - vec2(0.76, 0.72)) * vec2(2.0, 3.0)) * 2.0);
    c += uAuroraLow * 0.12 * clouds(vec2(p.x * 6.0, p.y * 11.0)) * sin(uv.y * 3.1);

    vec2 st = vec2(uv.x * aspect, uv.y);
    float stars = starfield(st, mix(163.0, 102.0, lightweight), 0.73) * 0.65
                + starfield(st, mix(73.0, 48.0, lightweight), 0.94) * 0.95;
    c += vec3(0.64, 0.82, 1.0) * stars * smoothstep(0.16, 0.48, uv.y);

    vec2 a = p;
    a.y += 0.20 * a.x + 0.035 * sin(a.x * 6.0 + time * 0.055);
    vec3 lights = curtain(a, 0.0) * 0.68 + curtain(a + vec2(0.25, 0.16), 1.0) * 0.58;
    if (lightweight < 0.5) {
      lights += curtain(a - vec2(0.20, 0.002), 2.0) * 0.36;
    }
    c += lights * smoothstep(0.26, 0.56, uv.y) * intensity;

    // Crescent Moon
    vec2 moon = (uv - vec2(mix(0.88, 0.82, mobile), 0.827)) * vec2(aspect, 1.0);
    float moonR = length(moon);
    float moonMask = 1.0 - smoothstep(0.014, 0.0155, moonR);
    vec2 moonSurface = moon * 68.0;
    float moonLight = 0.54 + 0.28 * clouds(moonSurface * 8.0) + 0.24 * sqrt(max(0.0, 1.0 - length(moonSurface)));
    float crescent = smoothstep(0.015, 0.023, length(moon - vec2(0.008, 0.004)));
    c += vec3(0.76, 0.83, 0.86) * moonMask * moonLight * (0.09 + 0.91 * crescent);
    c += vec3(0.17, 0.24, 0.34) * exp(-moonR * 31.0) * 0.50;

    float grain = hash(gl_FragCoord.xy + fract(time) * 0.001) - 0.5;
    gl_FragColor = vec4(pow(max(c + grain * 0.012, 0.00001), vec3(2.42)), 1.0);
    #include <colorspace_fragment>
  }
`

function drawTerrain(canvas, width, height, lite) {
  const scale = Math.min(1.6, window.devicePixelRatio || 1)
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, width, height)

  const w = width
  const h = height
  const rng = seeded(8072)
  const narrow = w < 760
  const horizon = narrow ? 0.59 : 0.694

  const fill = (points, color) => {
    ctx.fillStyle = color
    ctx.beginPath()
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)))
    ctx.closePath()
    ctx.fill()
  }

  const ranges = [
    { offset: 0, height: 0.17, color: '#152e44', snow: '#4a697c', shade: '#1c384c', haze: '#163644' },
    { offset: 0.034, height: 0.121, color: '#132b3c', snow: '#3e5e6f', shade: '#152e3e', haze: '#142d3c' },
    { offset: 0.068, height: 0.086, color: '#0e2634', snow: '#2c4d5a', shade: '#102a39', haze: '#122b38' },
  ]

  for (const [index, layer] of ranges.entries()) {
    const base = horizon - 0.052 + layer.offset
    const outline = [[-0.14, base]]
    const faces = []
    let x = -0.16 + index * 0.03
    while (x < 1.21) {
      const span = 0.067 + rng() * 0.18
      const elevation = layer.height * (0.38 + rng() * 0.68)
      const peak = x + span * (0.30 + rng() * 0.28)
      const top = base - elevation
      const left = [x, base - 0.003]
      const tip = [peak, top]
      const right = [x + span, base]
      const a = [x + (peak - x) * 0.57, base - elevation * 0.51]
      const b = [peak + (x + span - peak) * 0.26, base - elevation * 0.69]
      const c = [peak + (x + span - peak) * 0.58, base - elevation * 0.36]
      outline.push(left, a, tip, b, c, right)
      faces.push({ left, tip, right, a, b, c, elevation, span })
      x += span * 0.87
    }
    const body = ctx.createLinearGradient(0, (base - layer.height) * h, 0, (base + 0.06) * h)
    body.addColorStop(0, layer.color)
    body.addColorStop(1, layer.haze)
    fill([...outline, [1.2, horizon + 0.1], [-0.2, horizon + 0.1]], body)

    for (const { tip, right, a, b, c, elevation, span } of faces) {
      const [px, py] = tip
      const ridge = [px + span * 0.13, py + elevation * 0.75]
      fill([tip, b, c, right, ridge, [px + span * 0.024, py + elevation * 0.31]], layer.shade)
      ctx.globalAlpha = 0.68
      fill([
        a, tip, b,
        [px + span * 0.045, py + elevation * 0.22],
        [px + span * 0.059, py + elevation * 0.45],
        [px - span * 0.013, py + elevation * 0.34],
        [px - span * 0.064, py + elevation * 0.51],
        [px - span * 0.082, py + elevation * 0.43],
      ], layer.snow)
      ctx.globalAlpha = 0.26
      fill([tip, [px + span * 0.018, py + elevation * 0.27], ridge, [px + span * 0.085, py + elevation * 0.55], b], layer.snow)
      ctx.globalAlpha = 1
    }
  }

  function pine(x, y, ph, color, widthFactor) {
    const half = ph * widthFactor
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y - ph)
    for (let i = 1; i <= 7; i++) {
      const k = i / 7
      const yy = y - ph + ph * k * 0.94
      const xx = half * k
      ctx.lineTo(x - xx, yy)
      ctx.lineTo(x - xx * 0.55, yy - ph * 0.028)
    }
    ctx.lineTo(x - half * 0.12, y)
    ctx.lineTo(x + half * 0.12, y)
    for (let i = 7; i > 0; i--) {
      const k = i / 7
      const yy = y - ph + ph * k * 0.94
      const xx = half * k
      ctx.lineTo(x + xx * 0.5, yy - ph * 0.023)
      ctx.lineTo(x + xx, yy + ph * 0.027)
    }
    ctx.closePath()
    ctx.fill()
  }

  for (let row = 0; row < 3; row++) {
    const y = h * (horizon + row * 0.018)
    const color = ['#193647', '#102b3a', '#0a2331'][row]
    for (let x = -20; x < w + 20; x += 4 + rng() * 10) {
      const slope = Math.pow(Math.abs(x / w - 0.57) * 1.75, 1.5)
      pine(x, y + rng() * h * 0.017 + Math.sin((x / w) * 9 + row) * h * 0.013, (0.012 + rng() * 0.039) * (1 + slope * 0.62) * h, color, 0.18 + rng() * 0.12)
    }
  }

  const snow = ctx.createLinearGradient(0, (horizon + 0.022) * h, 0, h)
  snow.addColorStop(0, '#163543')
  snow.addColorStop(0.18, '#213e4b')
  snow.addColorStop(0.54, '#142b3c')
  snow.addColorStop(1, '#05111e')
  fill([
    [-0.1, horizon + 0.034], [0.04, horizon + 0.043], [0.2, horizon + 0.025],
    [0.35, horizon + 0.047], [0.55, horizon + 0.038], [0.74, horizon + 0.045],
    [0.9, horizon + 0.023], [1.1, horizon + 0.041], [1.1, 1], [-0.1, 1],
  ], snow)

  for (let j = 0; j < 12; j++) {
    const y = h * (horizon + 0.055 + j * 0.021)
    const drift = ctx.createLinearGradient(0, y, 0, y + h * 0.030)
    drift.addColorStop(0, 'rgba(119,170,184,0)')
    drift.addColorStop(0.45, 'rgba(119,170,184,0.09)')
    drift.addColorStop(1, 'rgba(119,170,184,0)')
    ctx.fillStyle = drift
    ctx.beginPath()
    ctx.moveTo(-20, y)
    ctx.bezierCurveTo(w * 0.26, y - h * 0.016, w * 0.69, y + h * 0.029, w + 20, y - h * 0.006)
    ctx.lineTo(w + 20, y + h * 0.018)
    ctx.bezierCurveTo(w * 0.6, y + h * 0.04, w * 0.3, y + h * 0.012, -20, y + h * 0.026)
    ctx.fill()
  }

  const speckCount = lite ? 2800 : 10000
  for (let i = 0; i < speckCount; i++) {
    const x = rng() * w
    const y = h * (horizon + 0.05 + rng() * (0.95 - horizon))
    const depth = (y / h - horizon) * 3
    ctx.fillStyle = rng() < 0.5 ? 'rgba(161,199,212,0.10)' : 'rgba(0,13,29,0.15)'
    ctx.fillRect(x, y, (0.2 + rng() * 4.2) * depth, 0.3 + depth * rng())
  }

  for (let i = 0; i < 34; i++) {
    const side = i % 2
    const x = (side ? 0.84 + rng() * 0.19 : rng() * 0.18 - 0.01) * w
    const y = h * (horizon + 0.039 + rng() * 0.025)
    pine(x, y, h * (0.022 + rng() * 0.057) * (narrow ? 0.8 : 1), side ? '#0a202d' : '#0b202c', 0.19 + rng() * 0.09)
  }

  const vignette = ctx.createLinearGradient(0, h * 0.78, 0, h)
  vignette.addColorStop(0, 'rgba(3,10,18,0)')
  vignette.addColorStop(1, 'rgba(3,10,18,0.62)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, h * 0.78, w, h * 0.22)
}

export function makeSky(lite, config) {
  const scene = new T.Scene()
  const camera = new T.Camera()
  const quad = new T.PlaneGeometry(2, 2)
  const theme = AURORA_THEMES[config.auroraTheme] || AURORA_THEMES.emerald
  const uniforms = {
    time: { value: 0 },
    aspect: { value: 1 },
    mobile: { value: 0 },
    lightweight: { value: lite ? 1 : 0 },
    intensity: { value: config.auroraIntensity ?? 1 },
    uAuroraLow: { value: new T.Vector3(...theme.low) },
    uAuroraHigh: { value: new T.Vector3(...theme.high) },
    uAuroraAccent: { value: new T.Vector3(...theme.accent) },
    uSkyBottom: { value: new T.Vector3(...theme.skyBottom) },
    uSkyTop: { value: new T.Vector3(...theme.skyTop) },
  }

  const sky = new T.Mesh(
    quad,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: screenVertex,
      fragmentShader: skyFragment,
      depthTest: false,
      depthWrite: false,
    }),
  )
  sky.frustumCulled = false
  scene.add(sky)

  const texture = new T.CanvasTexture(document.createElement('canvas'))
  texture.colorSpace = T.SRGBColorSpace
  const terrain = new T.Mesh(
    quad,
    new T.ShaderMaterial({
      uniforms: { image: { value: texture } },
      vertexShader: screenVertex,
      fragmentShader: `
        uniform sampler2D image;
        varying vec2 vUv;
        void main() {
          gl_FragColor = texture2D(image, vUv);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  )
  terrain.frustumCulled = false
  terrain.renderOrder = 1
  scene.add(terrain)

  function applyConfig(next) {
    const nextTheme = AURORA_THEMES[next.auroraTheme] || AURORA_THEMES.emerald
    uniforms.intensity.value = next.auroraIntensity ?? 1
    uniforms.uAuroraLow.value.set(...nextTheme.low)
    uniforms.uAuroraHigh.value.set(...nextTheme.high)
    uniforms.uAuroraAccent.value.set(...nextTheme.accent)
    uniforms.uSkyBottom.value.set(...nextTheme.skyBottom)
    uniforms.uSkyTop.value.set(...nextTheme.skyTop)
  }

  return {
    scene,
    camera,
    uniforms,
    applyConfig,
    resize(width, height) {
      uniforms.aspect.value = width / height
      uniforms.mobile.value = width < 760 ? 1 : 0
      drawTerrain(texture.image, width, height, lite)
      texture.needsUpdate = true
    },
    dispose() {
      quad.dispose()
      sky.material.dispose()
      terrain.material.dispose()
      texture.dispose()
    },
  }
}

// Shooting stars / Meteors adapted for the Aurora night sky
export function makeMeteors() {
  const cards = new T.PlaneGeometry(1, 1)
  const uniforms = { uClock: { value: 0 }, uSpan: { value: 36 } }
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    toneMapped: false,
    uniforms,
    vertexShader: `
      uniform float uClock, uSpan;
      varying vec2 vUv;
      varying float vFade, vSeed;
      float hash(float x) { return fract(sin(x * 59.25) * 40712.326); }
      void main() {
        float lane = position.z;
        float interval = 3.2 + lane * 1.45;
        float phase = (uClock + lane * 2.13) / interval;
        float clock = fract(phase) * interval;
        float key = floor(phase) + lane * 31.0;
        float age = clamp(clock / (0.72 + hash(key + 12.0) * 0.45), 0.0, 1.0);
        float slope = 0.34 + hash(key + 3.0) * 0.28;
        vec2 direction = normalize(vec2(1.0, -slope));
        vec2 head = vec2((hash(key + 5.0) - 0.65) * uSpan, 8.5 + hash(key + 7.0) * 8.5) + direction * age * 14.5;
        vec2 xy = head + direction * (position.x - 0.5) * 6.8 + vec2(-direction.y, direction.x) * position.y * 0.52;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(xy, -22.0 - lane * 2.4, 1.0);
        vFade = smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(0.56, 1.0, age));
        vUv = uv;
        vSeed = hash(key + 9.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying float vFade, vSeed;
      void main() {
        float d = abs(vUv.y - 0.5);
        float tail = pow(vUv.x, 2.3) * exp(-d * d * 210.0);
        float thread = pow(vUv.x, 4.9) * exp(-d * d * 1250.0);
        float head = exp(-pow((vUv.x - 0.936) * 16.0, 2.0) - d * d * 19.0);
        float fade = (1.0 - smoothstep(0.93, 1.0, vUv.x)) * vFade;
        if (fade < 0.003) discard;
        vec3 col = mix(vec3(0.45, 0.88, 1.35), vec3(1.12, 1.05, 0.92), vSeed);
        gl_FragColor = vec4(col, fade * (tail * 0.52 + thread + head * 0.85));
      }
    `,
  })

  const positions = []
  const uvs = []
  const index = cards.index
  for (let lane = 0; lane < 3; lane++) {
    for (let i = 0; i < index.count; i++) {
      const v = index.getX(i)
      positions.push(cards.attributes.position.getX(v), cards.attributes.position.getY(v), lane)
      uvs.push(cards.attributes.uv.getX(v), cards.attributes.uv.getY(v))
    }
  }
  cards.dispose()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  return {
    object: mesh,
    update(time, visible) {
      mesh.visible = Boolean(visible)
      uniforms.uClock.value = time
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

// 3D Crystalline Snowflake Shader Particles
export function makeSnowfall(lite) {
  const rng = seeded(4817)
  const maxCount = lite ? 420 : 1400
  const points = []
  const sizes = []
  const seeds = []
  for (let i = 0; i < maxCount; i++) {
    const angle = rng() * TAU
    const r = Math.sqrt(rng()) * 32
    points.push(Math.cos(angle) * r, rng() * 30, Math.sin(angle) * r)
    sizes.push(1.2 + Math.pow(rng(), 3.2) * 5.8)
    seeds.push(rng())
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('seed', new T.Float32BufferAttribute(seeds, 1))
  geo.setAttribute('size', new T.Float32BufferAttribute(sizes, 1))

  const uniforms = { time: { value: 0 }, pixels: { value: 1 } }
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float time;
      uniform float pixels;
      attribute float seed;
      attribute float size;
      varying float vAlpha;
      varying float vSpin;
      varying float vCrystal;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * (0.42 + seed * 0.85) + 34.0, 30.0) - 10.0;
        p.x += sin(time * 0.52 + seed * 37.0 + p.y * 0.30) * (0.40 + seed * 0.55);
        p.z += cos(time * 0.41 + seed * 41.0) * 0.55;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vAlpha = smoothstep(3.0, 11.0, -mv.z) * (0.28 + seed * 0.62) * smoothstep(-9.5, -5.8, p.y);
        vSpin = time * (0.35 + seed * 0.5) + seed * 42.0;
        vCrystal = smoothstep(2.2, 4.5, size);
        gl_PointSize = clamp(size * pixels * 44.0 / max(2.0, -mv.z), 1.4, 22.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying float vSpin;
      varying float vCrystal;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float soft = exp(-r * r * 4.8) * (1.0 - smoothstep(0.65, 1.0, r));
        float sector = mod(atan(p.y, p.x) + vSpin + 0.523599, 1.047198) - 0.523599;
        float shaft = abs(sin(sector)) * r;
        float stem = (1.0 - smoothstep(0.025, 0.08, shaft)) * (1.0 - smoothstep(0.62, 0.88, r));
        float branch = (1.0 - smoothstep(0.025, 0.065, abs(shaft - (0.70 - r) * 0.58)))
          * smoothstep(0.32, 0.46, r) * (1.0 - smoothstep(0.64, 0.72, r));
        float crystal = stem * 0.68 + branch * 0.48 + exp(-r * r * 16.0) * 0.68;
        float a = mix(soft, crystal, vCrystal) * vAlpha;
        if (a < 0.015) discard;
        gl_FragColor = vec4(vec3(0.74, 0.89, 1.0), a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  })

  const snow = new T.Points(geo, mat)
  snow.frustumCulled = false
  return {
    object: snow,
    setDensity(density) {
      geo.setDrawRange(0, Math.round(maxCount * Math.max(0, Math.min(1, density))))
    },
    update(time, pixels) {
      uniforms.time.value = time
      uniforms.pixels.value = pixels
    },
    dispose() {
      geo.dispose()
      mat.dispose()
    },
  }
}
