import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { seeded, TAU } from './random.js'

export const startY = -5.5
const height = 13.1
const radius = 5.15
const makeColor = value => new T.Color(value)
const dummy = new T.Object3D()
const up = new T.Vector3(0, 1, 0)

function widthAt(t) {
  return radius * Math.pow(Math.max(0, 1 - t), 0.82) * (0.85 + 0.15 * Math.min(1, t * 10))
}

function burstTarget(rng) {
  const yaw = rng() * TAU
  const vertical = rng() * 2 - 1
  const reach = Math.pow(rng(), 0.36)
  const horizontal = Math.sqrt(1 - vertical * vertical) * reach
  const burstRadius = 8.5
  return new T.Vector3(
    Math.cos(yaw) * horizontal * burstRadius,
    1.5 + vertical * reach * burstRadius,
    Math.sin(yaw) * horizontal * burstRadius,
  )
}

// Parametric 3D volumetric heart target scaled to match the tree stage
function heartTarget(rng) {
  const a = rng() * TAU
  const s = Math.sin(a)
  const bx = 16 * s * s * s * 0.42
  const by = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.43 + 1.0
  const depth = rng() * 2 - 1
  const silhouette = Math.sqrt(Math.max(0, 1 - depth * depth))
  const fill = silhouette * (rng() < 0.78 ? 0.88 + rng() * 0.12 : Math.sqrt(rng()))
  return new T.Vector3(
    bx * fill,
    by * fill + 1.4,
    depth * (2.8 + 0.55 * Math.abs(s)),
  )
}

function dissolveDuringMorph(material, dissolve) {
  material.onBeforeCompile = shader => {
    shader.uniforms.treeDissolve = dissolve
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSprigPosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSprigPosition = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float treeDissolve;\nvarying vec3 vSprigPosition;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (treeDissolve > 0.0) {
          vec3 cell = floor(vSprigPosition * 8.0);
          float threshold = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          if (threshold < treeDissolve) discard;
        }
        `,
      )
  }
}

function needleGeometry(lite) {
  const rng = seeded(5479)
  const vertices = []
  const colors = []
  const wood = []
  const shades = ['#10382d', '#204e38', '#235641', '#142f28', '#2b614b', '#19503b', '#3e715c'].map(makeColor)
  const frosts = ['#5d8473', '#809d8c', '#c2d8c9'].map(makeColor)
  const tip = new T.Vector3()
  const branch = new T.Vector3()
  const stock = new T.CylinderGeometry(0.61, 1, 1, 5, 1).toNonIndexed()
  const branches = lite ? 17 : 23

  for (let tier = 0; tier < branches; tier++) {
    const level = 0.055 + (tier / (branches - 1)) * 0.917
    const spokes = Math.round(17 - level * 9)
    for (let j = 0; j < spokes; j++) {
      const theta = (j / spokes) * TAU + tier * 0.83 + (rng() - 0.5) * 0.30
      const length = widthAt(level) * (0.76 + 0.30 * rng())
      const y = startY + height * level + (rng() - 0.5) * 0.34
      const x = Math.cos(theta)
      const z = Math.sin(theta)
      const lift = (rng() - 0.41) * 0.41 + 0.17
      const curl = 0.54 + length * 0.065
      const curve = new T.CubicBezierCurve3(
        new T.Vector3(x * 0.12, y, z * 0.12),
        new T.Vector3(x * length * 0.40, y - 0.36, z * length * 0.40),
        new T.Vector3(x * length * 0.76, y + lift - curl, z * length * 0.76),
        new T.Vector3(x * length, y + lift, z * length),
      )

      for (let k = 0; k < 4; k++) {
        const a = curve.getPoint(k / 4)
        const b = curve.getPoint((k + 1) / 4)
        branch.subVectors(b, a)
        dummy.position.copy(a).lerp(b, 0.5)
        dummy.quaternion.setFromUnitVectors(up, tip.copy(branch).normalize())
        const thickness = (0.027 + length * 0.011) * (1 - k * 0.17)
        dummy.scale.set(thickness, branch.length(), thickness)
        dummy.updateMatrix()
        wood.push(stock.clone().applyMatrix4(dummy.matrix))
      }

      const sprigs = lite ? 18 : 34
      for (let k = 0; k < sprigs; k++) {
        const u = 0.08 + (k / sprigs) * 0.91
        const node = curve.getPoint(u)
        const angle = theta + (k % 2 ? 1 : -1) * (0.29 + rng() * 1.32)
        const alongX = Math.cos(angle)
        const alongZ = Math.sin(angle)
        const sprigLength = (0.10 + length * 0.175) * Math.pow(1 - u, 0.45) * (0.64 + 0.61 * rng())
        const sprigRise = 0.14 + rng() * 0.55
        const needles = lite ? 8 : 14
        const spruce = shades[Math.floor(rng() * shades.length)]
        const under = rng() < 0.22
        for (let n = 0; n < needles; n++) {
          const v = (n + 0.4) / needles
          const spin = n * 2.399963 + (rng() - 0.5) * 0.78
          const xx = node.x + alongX * sprigLength * v
          const zz = node.z + alongZ * sprigLength * v
          const yy = node.y + sprigLength * v * sprigRise
          const slender = (0.095 + rng() * 0.17 + length * 0.016) * (1 - v * 0.55)
          const ox = Math.cos(spin) * Math.sin(angle)
          const oz = -Math.cos(spin) * Math.cos(angle)
          const oy = Math.sin(spin) * 0.78 + (under ? -0.17 : 0.22)
          const blade = 0.012 + rng() * 0.019
          const blX = Math.sin(angle) * blade
          const blZ = -Math.cos(angle) * blade
          vertices.push(
            xx - blX, yy - 0.007, zz - blZ,
            xx + blX, yy + 0.009, zz + blZ,
            xx + (ox + alongX * 0.40) * slender, yy + oy * slender, zz + (oz + alongZ * 0.40) * slender,
          )
          const frost = oy > 0.31 && rng() < 0.16 && u > 0.48
          const shade = frost ? frosts[Math.floor(rng() * frosts.length)] : spruce
          const value = 0.52 + rng() * 0.48
          colors.push(
            spruce.r * 0.48, spruce.g * 0.48, spruce.b * 0.48,
            spruce.r * value, spruce.g * value, spruce.b * value,
            shade.r * 1.16, shade.g * 1.16, shade.b * 1.16,
          )
        }
      }
    }
  }
  stock.dispose()
  const needlesGeo = new T.BufferGeometry()
  needlesGeo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  needlesGeo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  needlesGeo.computeVertexNormals()
  const branchesGeo = mergeGeometries(wood)
  wood.forEach(g => g.dispose())
  return { needles: needlesGeo, branches: branchesGeo }
}

const pointVertex = `
  uniform float time;
  uniform float spread;
  uniform float heart;
  uniform float burstScale;
  uniform float pixels;
  uniform float audio;
  uniform float garland;
  attribute vec3 drift;
  attribute vec3 heartPos;
  attribute vec3 color;
  attribute float seed;
  attribute float size;
  attribute float kind;
  varying vec3 vColor;
  varying float vKind;
  varying float vBurst;
  varying float vHeart;

  void main() {
    float s = seed * 6.283185;
    vec3 target = position + drift;
    // Scale the sphere uniformly so narrow viewports keep a circular silhouette.
    vec3 burstCenter = vec3(0.0, 1.5, 0.0);
    target = burstCenter + (target - burstCenter) * burstScale;

    vec3 p = mix(position, target, spread);
    p += spread * (1.0 - heart) * vec3(
      sin(time * 0.61 + s) * 0.62,
      cos(time * 0.48 + s) * 0.56,
      sin(time * 0.54 + s) * 0.62
    );

    // 3D Heart Morph with gentle heartbeat & swirl
    if (heart > 0.001) {
      float pulse = max(0.0, sin(time * 2.8 + 0.5));
      float p2 = pulse * pulse;
      float beat = 1.0 + sin(time * 2.8) * 0.035 + (p2 * p2) * 0.045 + audio * 0.09;
      vec3 hp = heartPos * beat;
      float swirl = (1.0 - heart) * 2.4 * (seed - 0.5);
      float cs = cos(swirl), sn = sin(swirl);
      vec3 blended = mix(p, hp, smoothstep(0.0, 1.0, heart));
      blended.xz = mat2(cs, -sn, sn, cs) * blended.xz;
      blended += heart * vec3(
        sin(time * 1.1 + s) * 0.09,
        cos(time * 0.9 + s) * 0.09,
        sin(time * 1.0 + s * 1.3) * 0.09
      );
      p = blended;
    }

    float wave = 0.5 + 0.5 * sin(time * (1.3 + seed * 3.0) + s * 4.0);
    vBurst = smoothstep(0.06, 0.78, spread);
    vHeart = smoothstep(0.05, 0.85, heart);

    float chaseBase = 0.5 + 0.5 * sin(position.y * 1.58 - time * 1.85);
    float chase = chaseBase * chaseBase * chaseBase;
    float sparkle = mix(0.68 + 0.68 * (wave * wave), 0.93 + 0.21 * wave + 0.24 * chase, garland);

    vec3 heartTint = mix(vec3(1.22, 0.22, 0.48), vec3(1.26, 0.72, 0.56), fract(seed * 3.7));
    heartTint = mix(heartTint, vec3(1.35, 0.92, 0.84), smoothstep(0.84, 1.0, seed));
    vec3 baseCol = color * (sparkle + audio * 0.36) * (1.0 + 1.35 * vBurst * (1.0 - vHeart * 0.6));
    vColor = mix(baseCol, heartTint * (0.76 + 0.48 * wave + audio * 0.32), vHeart);
    vKind = max(kind, vHeart * step(0.91, seed) * 0.75);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float sparkSize = size + vBurst * (1.0 - vHeart * 0.4) * (3.8 + 5.1 * seed * seed) + vHeart * (2.6 + 3.4 * seed * seed);
    gl_PointSize = clamp(sparkSize * pixels * 35.0 / max(1.0, -mv.z) * (1.0 + audio * 0.05), 1.0, 96.0);
    gl_Position = projectionMatrix * mv;
  }
`

const pointFragment = `
  varying vec3 vColor;
  varying float vKind;
  varying float vBurst;
  varying float vHeart;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    float glowPow = mix(44.0, 16.0, max(vBurst, vHeart * 0.85));
    float core = exp(-r * r * glowPow);
    float halo = exp(-r * r * mix(9.0, 6.2, max(vBurst, vHeart * 0.8))) * (1.0 - smoothstep(0.57, 1.0, r));
    float glint = exp(-abs(p.x) * 36.0 - abs(p.y) * 6.0) + exp(-abs(p.y) * 41.0 - abs(p.x) * 6.0);
    float brightness = halo * (0.66 + 0.18 * max(vBurst, vHeart)) + core * 0.84 + glint * vKind * 0.66;
    if (brightness < 0.015) discard;
    gl_FragColor = vec4(vColor + core * 0.65, brightness);
    #include <colorspace_fragment>
  }
`

export function makePoints(rows, garland = false) {
  const geometry = new T.BufferGeometry()
  const attrDefs = [
    ['position', 3],
    ['drift', 3],
    ['heartPos', 3],
    ['color', 3],
    ['seed', 1],
    ['size', 1],
    ['kind', 1],
  ]
  for (const [name, itemSize] of attrDefs) {
    const data = new Float32Array(rows.length * itemSize)
    for (let i = 0; i < rows.length; i++) {
      const val = rows[i][name]
      if (itemSize === 1) {
        data[i] = val
      } else {
        data[i * 3] = val[0]
        data[i * 3 + 1] = val[1]
        data[i * 3 + 2] = val[2]
      }
    }
    geometry.setAttribute(name, new T.BufferAttribute(data, itemSize))
  }
  const uniforms = {
    time: { value: 0 },
    spread: { value: 0 },
    heart: { value: 0 },
    burstScale: { value: 1 },
    pixels: { value: 1 },
    audio: { value: 0 },
    garland: { value: garland ? 1 : 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: pointVertex,
    fragmentShader: pointFragment,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const points = new T.Points(geometry, material)
  points.frustumCulled = false
  return points
}

function particleRows(count, config) {
  const rng = seeded(4618)
  const burstRng = seeded(28749)
  const heartRng = seeded(91827)
  const tints = [config.primary, config.accent, '#fff2d5', '#a6defb'].map(makeColor)
  return Array.from({ length: count }, () => {
    const t = Math.pow(rng(), 1.36) * 0.99
    const angle = rng() * TAU
    const r = widthAt(t) * (0.55 + rng() * 0.49)
    const y = startY + height * t + (rng() - 0.5) * 0.43
    const x = Math.cos(angle) * r
    const z = Math.sin(angle) * r
    const p = rng()
    const bright = rng()
    const tint = tints[p < 0.60 ? 0 : p < 0.80 ? 1 : p < 0.92 ? 2 : 3].clone().multiplyScalar(0.16 + bright * 0.58)
    const target = burstTarget(burstRng)
    const hp = heartTarget(heartRng)
    return {
      position: [x, y, z],
      drift: [target.x - x, target.y - y, target.z - z],
      heartPos: [hp.x, hp.y, hp.z],
      color: tint.toArray(),
      seed: rng(),
      size: 0.78 + bright * bright * (bright > 0.978 ? 11.4 : 4.6),
      kind: bright > 0.988 ? 0.64 : 0,
    }
  })
}

// Orbiting Rose-Gold Wisps around the 3D Heart
function makeHeartWisps() {
  const rng = seeded(3837)
  const count = 480
  const seeds = Float32Array.from({ length: count * 3 }, () => rng())
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(seeds, 3))
  const uniforms = { time: { value: 0 }, strength: { value: 0 }, pixels: { value: 1 } }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      uniform float time, pixels;
      varying vec3 vSpark;
      void main() {
        vec3 seed = position;
        float angle = seed.x * 6.283185 + time * (0.30 + 0.22 * seed.y);
        float radius = 7.4 + seed.y * 3.6 + sin(time * 0.8 + seed.z * 9.0) * 0.8;
        vec3 q = vec3(
          cos(angle) * radius,
          -2.4 + seed.z * 8.6 + sin(angle * 2.0 + seed.y * 10.0) * 1.4,
          sin(angle) * radius
        );
        vec4 eye = modelViewMatrix * vec4(q, 1.0);
        gl_Position = projectionMatrix * eye;
        float z3 = seed.z * seed.z * seed.z;
        gl_PointSize = clamp((16.0 + z3 * 72.0) * pixels / max(3.0, -eye.z), 1.5, 16.0);
        float tw = 0.5 + 0.5 * cos(angle * 5.0 + seed.y * 19.0);
        float tw5 = tw * tw * tw * tw * tw;
        vSpark = vec3((0.36 + 0.64 * tw5) * (0.5 + seed.z * 0.5), seed.y, seed.z);
      }
    `,
    fragmentShader: `
      uniform float strength;
      varying vec3 vSpark;
      void main() {
        vec2 p = 2.0 * gl_PointCoord - 1.0;
        float r = dot(p, p);
        if (r > 1.0) discard;
        vec3 tint = mix(vec3(1.22, 0.18, 0.48), vec3(1.28, 0.78, 0.40), vSpark.y);
        float star = step(0.92, vSpark.z) * exp(-min(abs(p.x), abs(p.y)) * 16.0) * (1.0 - r);
        float a = (exp(-r * 5.2) + star * 0.55) * strength * vSpark.x;
        if (a < 0.01) discard;
        gl_FragColor = vec4(tint, a);
        #include <colorspace_fragment>
      }
    `,
  })
  const points = new T.Points(geometry, material)
  points.frustumCulled = false
  points.visible = false
  return { points, uniforms }
}

function curveLine(curve, r, material, segments = 96, sides = 5) {
  return new T.Mesh(new T.TubeGeometry(curve, segments, r, sides, false), material)
}

function garland(lite) {
  const group = new T.Group()
  const rng = seeded(36093)
  function location(t, braid = 0) {
    const k = 0.088 + 0.876 * t
    const a = t * TAU * 7.15
    const twist = t * TAU * 35
    const r = widthAt(k) * 1.025 + 0.095 + Math.cos(a * 2 + 0.8) * 0.07 + Math.cos(twist) * braid
    const y = startY + height * k + Math.sin(a * 2 + 0.9) * 0.115 + Math.sin(twist) * braid
    return new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
  }
  const makeCurve = braid => new T.CatmullRomCurve3(Array.from({ length: 400 }, (_, i) => location(i / 399, braid)))
  const curve = makeCurve(0.034)
  const secondary = makeCurve(-0.034)
  const gold = new T.MeshStandardMaterial({ color: '#f3ad56', metalness: 0.64, roughness: 0.31, emissive: '#ffad48', emissiveIntensity: 0.79 })
  const champagne = new T.MeshStandardMaterial({ color: '#dbad72', metalness: 0.67, roughness: 0.34, emissive: '#ffd89e', emissiveIntensity: 0.40 })
  const segments = lite ? 460 : 680
  group.add(curveLine(curve, 0.019, gold, segments, 5), curveLine(secondary, 0.012, champagne, segments, 5))

  const bulbs = []
  const colors = ['#ffc774', '#ffdf9e', '#fff0c6', '#ff9295', '#83ead7'].map(makeColor)
  const count = lite ? 210 : 320
  for (let i = 0; i < count; i++) {
    const progress = i / (count - 1)
    const pos = (i % 3 === 0 ? secondary : curve).getPointAt(progress)
    const accent = i % 11 === 4 || i % 11 === 8
    const glint = i % 23 === 0
    const tint = colors[glint ? 2 : accent ? (i % 2 ? 3 : 4) : i % 3 === 0 ? 1 : 0]
    bulbs.push({
      position: pos.toArray(),
      drift: [0, 0, 0],
      heartPos: pos.toArray(),
      color: tint.clone().multiplyScalar(glint ? 1.78 : 1.39).toArray(),
      seed: rng(),
      size: glint ? 21 : accent ? 11.6 : 8.1 + rng() * 3.8,
      kind: glint ? 0.85 : accent ? 0.10 : 0,
    })
  }
  const points = makePoints(bulbs, true)
  group.add(points)
  return { group, points }
}

function star() {
  const group = new T.Group()
  group.position.y = startY + height + 0.57
  const geom = new T.BufferGeometry()
  const vertices = []
  const colors = []
  const rim = makeColor('#ffb453').multiplyScalar(1.52)
  const highlight = makeColor('#fff0bf').multiplyScalar(2.8)
  const center = [0, 0, 0.29]
  const back = [0, 0, -0.29]
  const tips = Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * TAU) / 10
    const r = i % 2 ? 0.425 : 0.985
    return [Math.cos(a) * r, Math.sin(a) * r, 0]
  })
  for (let i = 0; i < 10; i++) {
    const a = tips[i]
    const b = tips[(i + 1) % 10]
    vertices.push(...center, ...a, ...b, ...back, ...b, ...a)
    const face = i % 2 ? rim : highlight
    colors.push(
      ...face.toArray(), ...highlight.toArray(), ...rim.toArray(),
      ...face.toArray(), ...rim.toArray(), ...highlight.toArray(),
    )
  }
  geom.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geom.computeVertexNormals()
  const material = new T.MeshStandardMaterial({
    color: '#ffd48c',
    vertexColors: true,
    emissive: '#ff9d47',
    emissiveIntensity: 0.87,
    metalness: 0.45,
    roughness: 0.24,
    side: T.DoubleSide,
  })
  const mesh = new T.Mesh(geom, material)
  const glow = makePoints([
    {
      position: [0, 0, 0.05],
      drift: [0, 0, 0],
      heartPos: [0, 0, 0.05],
      color: makeColor('#ffc77d').multiplyScalar(0.86).toArray(),
      seed: 0.4,
      size: 104,
      kind: 0.74,
    },
  ])
  const lamp = new T.PointLight('#ffc179', 13, 14, 2)
  group.add(mesh, glow, lamp)
  return { group, mesh, glow, lamp }
}

function seedInstances(geometry, material, capacity) {
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  return mesh
}

function place(mesh, i, x, y, z, sx, sy, sz, ax = 0, ay = 0, az = 0) {
  dummy.position.set(x, y, z)
  dummy.rotation.set(ax, ay, az)
  dummy.scale.set(sx, sy, sz)
  dummy.updateMatrix()
  mesh.setMatrixAt(i, dummy.matrix)
}

function ornamentMotion(home, rng, lift) {
  const target = burstTarget(rng)
  target.y = Math.max(startY + 0.3, target.y)
  const axis = new T.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize()
  return { home, target, axis, spin: (0.55 + rng() * 1.9) * (rng() < 0.5 ? -1 : 1), lift }
}

function animateOrnaments(parts, motion) {
  const matrices = parts.map(([mesh, stride = 1]) => ({ mesh, stride, home: mesh.instanceMatrix.array.slice() }))
  const transform = new T.Matrix4()
  const component = new T.Matrix4()
  const position = new T.Vector3()
  const translatedOrigin = new T.Vector3()
  const rotation = new T.Quaternion()
  let lastSpread = 0
  let lastScale = 1
  let lastCount = 0

  return (count, spread, scale) => {
    if (spread === lastSpread && scale === lastScale && count === lastCount) return
    if (spread === 0) {
      if (lastSpread !== 0) {
        for (const { mesh, home } of matrices) {
          mesh.instanceMatrix.array.set(home)
          mesh.instanceMatrix.needsUpdate = true
        }
      }
    } else {
      const rise = Math.sin(spread * Math.PI)
      for (let i = 0; i < count; i++) {
        const { home, target, axis, spin, lift } = motion[i]
        position.set(
          T.MathUtils.lerp(home.x, target.x * scale, spread),
          T.MathUtils.lerp(home.y, 1.5 + (target.y - 1.5) * scale, spread) + rise * lift,
          T.MathUtils.lerp(home.z, target.z * scale, spread),
        )
        rotation.setFromAxisAngle(axis, spin * spread)
        translatedOrigin.copy(home).applyQuaternion(rotation)
        transform.makeRotationFromQuaternion(rotation).setPosition(position.sub(translatedOrigin))
        for (const { mesh, stride, home: rest } of matrices) {
          for (let part = 0; part < stride; part++) {
            const instance = i * stride + part
            component.fromArray(rest, instance * 16).premultiply(transform)
            mesh.setMatrixAt(instance, component)
          }
        }
      }
      for (const { mesh } of matrices) mesh.instanceMatrix.needsUpdate = true
    }
    lastSpread = spread
    lastScale = scale
    lastCount = count
  }
}

function decorations(lite) {
  const rng = seeded(69917)
  const burstRng = seeded(86147)
  const boxes = new T.Group()
  const baubles = new T.Group()
  const ballMaterial = new T.MeshPhysicalMaterial({
    metalness: 0.74,
    roughness: 0.22,
    clearcoat: 0.8,
    clearcoatRoughness: 0.13,
    envMapIntensity: 1.25,
  })
  const metal = new T.MeshStandardMaterial({ color: '#f7bb64', metalness: 0.79, roughness: 0.29, envMapIntensity: 1.22 })
  const wrap = new T.MeshStandardMaterial({ roughness: 0.48, metalness: 0.37, envMapIntensity: 0.95 })
  const ribbon = new T.MeshStandardMaterial({ roughness: 0.34, metalness: 0.52, envMapIntensity: 1.15 })
  const capCount = 300
  const boxCap = 160
  const caps = seedInstances(new T.CylinderGeometry(0.49, 0.55, 0.38, 9), metal, capCount)
  const balls = seedInstances(new T.SphereGeometry(1, lite ? 9 : 14, lite ? 7 : 10), ballMaterial, capCount)
  const bands = seedInstances(new T.TorusGeometry(1.005, 0.026, 5, 14), metal, capCount)
  const packageWrap = seedInstances(new T.BoxGeometry(1, 1, 1), wrap, boxCap)
  const ribbonA = seedInstances(new T.BoxGeometry(1, 1, 1), ribbon, boxCap)
  const ribbonB = seedInstances(new T.BoxGeometry(1, 1, 1), ribbon, boxCap)
  const knots = seedInstances(new T.TorusGeometry(0.26, 0.085, 6, 10), ribbon, boxCap * 2)

  const ballRows = []
  const boxRows = []
  const ballMotion = []
  const boxMotion = []

  for (let i = 0; i < capCount; i++) {
    const k = 0.112 + Math.pow(rng(), 1.14) * 0.79
    const a = rng() * TAU
    const r = widthAt(k) * (0.86 + rng() * 0.16)
    const s = (i < 30 ? 0.17 : 0.085) + Math.pow(rng(), 1.7) * (i < 30 ? 0.20 : 0.16)
    const x = Math.cos(a) * r
    const y = startY + height * k
    const z = Math.sin(a) * r
    place(balls, i, x, y, z, s, s * (0.92 + rng() * 0.15), s)
    place(caps, i, x, y + s * 0.97, z, s, s, s)
    place(bands, i, x, y, z, s, s, s, Math.PI * 0.5, 0, rng() * 0.25)
    ballRows.push(rng())
    ballMotion.push(ornamentMotion(new T.Vector3(x, y, z), burstRng, 0.53))
  }

  for (let i = 0; i < boxCap; i++) {
    const crowd = i % 9
    const angle = (crowd * TAU) / 9 + (rng() - 0.5) * (0.45 + (i % 4) * 0.045)
    const dist = 3.4 + Math.pow(rng(), 0.73) * (2.75 + (crowd % 3) * 0.49)
    const bx = Math.cos(angle) * dist
    const bz = Math.sin(angle) * dist
    const size = i < 26 ? 0.45 + rng() * 0.72 : 0.16 + rng() * 0.36
    const tall = size * (0.47 + rng() * 0.62)
    const by = startY - 0.41 + tall * 0.5 + (i % 27 === 0 && i > 12 ? 0.29 : 0)
    const rot = rng() * TAU
    place(packageWrap, i, bx, by, bz, size, tall, size, 0, rot)
    place(ribbonA, i, bx, by, bz, size * 0.17, tall * 1.017, size * 1.014, 0, rot)
    place(ribbonB, i, bx, by, bz, size * 1.014, tall * 1.019, size * 0.14, 0, rot)
    for (let n = 0; n < 2; n++) {
      const sgn = n ? 1 : -1
      place(
        knots,
        i * 2 + n,
        bx + Math.cos(rot) * sgn * size * 0.13,
        by + tall * 0.57,
        bz - Math.sin(rot) * sgn * size * 0.13,
        size * 0.66,
        size * 0.44,
        size * 0.6,
        Math.PI * 0.44,
        0,
        sgn * 0.26,
      )
    }
    boxRows.push(rng())
    boxMotion.push(ornamentMotion(new T.Vector3(bx, by, bz), burstRng, 1.8))
  }

  boxes.add(packageWrap, ribbonA, ribbonB, knots)
  baubles.add(balls, caps, bands)
  const animateBalls = animateOrnaments([[balls], [caps], [bands]], ballMotion)
  const animateBoxes = animateOrnaments([[packageWrap], [ribbonA], [ribbonB], [knots, 2]], boxMotion)

  function update(config) {
    const gold = makeColor(config.bellColor)
    const cranberry = makeColor('#a82644')
    const ivory = makeColor('#edf0d7')
    const glass = makeColor('#387e84')
    const red = makeColor(config.box1)
    const green = makeColor(config.box2)
    const honey = makeColor('#f6c979')
    const pearl = makeColor('#e5eee0')
    const bellCount = Math.max(0, Math.min(capCount, Math.round(config.bells)))
    const boxCount = Math.max(0, Math.min(boxCap, Math.round(config.boxes)))

    for (let i = 0; i < bellCount; i++) {
      const k = ballRows[i]
      balls.setColorAt(i, k < 0.42 ? gold : k < 0.68 ? cranberry : k < 0.84 ? ivory : glass)
    }
    for (let i = 0; i < boxCount; i++) {
      const k = boxRows[i]
      const tint = k > 0.86 ? pearl : k > 0.49 ? green : red
      packageWrap.setColorAt(i, tint)
      ribbonA.setColorAt(i, k > 0.86 ? red : honey)
      ribbonB.setColorAt(i, k > 0.86 ? red : honey)
      knots.setColorAt(i * 2, k > 0.86 ? red : honey)
      knots.setColorAt(i * 2 + 1, k > 0.86 ? red : honey)
    }
    balls.count = caps.count = bands.count = bellCount
    packageWrap.count = ribbonA.count = ribbonB.count = boxCount
    knots.count = boxCount * 2
    for (const mesh of [balls, packageWrap, ribbonA, ribbonB, knots]) {
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  return {
    boxes,
    baubles,
    update,
    frame(spread, scale) {
      animateBalls(balls.count, spread, scale)
      animateBoxes(packageWrap.count, spread, scale)
    },
  }
}

export function makeTree(lite, config) {
  const tree = new T.Group()
  const body = new T.Group()
  const branch = needleGeometry(lite)
  const needleMaterial = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    side: T.DoubleSide,
    envMapIntensity: 0.72,
  })
  const wood = new T.MeshStandardMaterial({ color: '#433327', roughness: 0.93 })
  const branchWood = wood.clone()
  const dissolve = { value: 0 }
  dissolveDuringMorph(needleMaterial, dissolve)
  dissolveDuringMorph(branchWood, dissolve)

  const foliage = new T.Group()
  foliage.add(new T.Mesh(branch.branches, branchWood), new T.Mesh(branch.needles, needleMaterial))
  const trunk = new T.Mesh(new T.CylinderGeometry(0.13, 0.28, 2.55, 9), wood)
  trunk.position.y = startY + 0.68
  body.add(trunk, foliage)

  const bulbs = garland(lite)
  const topper = star()
  const jewelry = decorations(lite)
  body.add(bulbs.group, topper.group, jewelry.baubles, jewelry.boxes)
  tree.add(body)

  const heartWisps = makeHeartWisps()
  tree.add(heartWisps.points)

  let particles = null
  let previous = null

  function update(settings) {
    if (!previous || ['particles', 'primary', 'accent'].some(key => previous[key] !== settings[key])) {
      if (particles) {
        tree.remove(particles)
        particles.geometry.dispose()
        particles.material.dispose()
      }
      particles = makePoints(particleRows(settings.particles, settings))
      tree.add(particles)
    }
    if (!previous || ['boxes', 'bells', 'box1', 'box2', 'bellColor'].some(key => previous[key] !== settings[key])) {
      jewelry.update(settings)
    }
    previous = { ...settings }
  }

  update(config)

  return {
    root: tree,
    update,
    frame({ time, dt, spread, heart, burstScale, audio, pixels, reduce, spinBoost = 0 }) {
      if (!reduce) {
        const baseSpin = heart > 0.5 ? 0.22 : 0.12
        tree.rotation.y += dt * baseSpin
      }
      // Explicit hand motion should work even with reduced background animation enabled.
      tree.rotation.y += dt * spinBoost

      // Hide solid tree body smoothly when morphing into 3D Heart
      const bodyScale = Math.max(0.001, 1 - T.MathUtils.smoothstep(heart, 0.05, 0.75))
      body.visible = bodyScale > 0.01
      body.scale.setScalar(bodyScale)
      body.position.y = (1 - bodyScale) * -1.2

      // Dissolve needles smoothly during Burst or Heart
      dissolve.value = T.MathUtils.smoothstep(Math.max(spread, heart * 1.15), 0.04, 0.61)
      foliage.visible = dissolve.value < 1
      const crownWidth = 1 + 0.21 * dissolve.value
      foliage.scale.set(crownWidth, 1, crownWidth)

      if (body.visible) {
        jewelry.frame(spread * (1 - heart * 0.7), burstScale)
      }

      topper.mesh.rotation.y = reduce ? 0.07 : Math.sin(time * 0.54) * 0.7
      topper.mesh.rotation.z = reduce ? 0.04 : Math.sin(time * 0.61) * 0.085
      topper.group.scale.setScalar((1 + audio * 0.22) * bodyScale)
      topper.lamp.intensity = (3.5 + audio * 14) * bodyScale

      // Heart orbiting wisps
      heartWisps.points.visible = heart > 0.03
      heartWisps.uniforms.time.value = time
      heartWisps.uniforms.strength.value = T.MathUtils.smoothstep(heart, 0.1, 0.85)
      heartWisps.uniforms.pixels.value = pixels

      for (const pts of [particles, bulbs.points, topper.glow]) {
        const u = pts.material.uniforms
        u.time.value = time
        u.pixels.value = pixels
        u.audio.value = audio
      }
      const pu = particles.material.uniforms
      pu.spread.value = spread
      pu.heart.value = heart
      pu.burstScale.value = burstScale
    },
  }
}
