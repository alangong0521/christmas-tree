import * as T from 'three'

const TAU = Math.PI * 2
const DB_NAME = 'aurora_wish_gallery_v1'
const STORE_NAME = 'photos'

// Procedural winter illustrations for default gallery frames
function drawDefaultCard(kind) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')

  const palettes = [
    ['#071b2d', '#0f3b4c', '#20e3a2', '极光之夜'],
    ['#181130', '#3d1c58', '#f6a6c8', '星辰许愿'],
    ['#0b1d2e', '#1e4259', '#ffd47d', '雪夜木屋'],
    ['#21101d', '#541f2d', '#ff9b6a', '冬日暖礼'],
    ['#091a2c', '#183f58', '#8ee3ff', '冬松月影'],
  ]
  const [top, mid, glow, caption] = palettes[kind % palettes.length]
  const bg = ctx.createLinearGradient(0, 0, 0, 512)
  bg.addColorStop(0, top)
  bg.addColorStop(0.68, mid)
  bg.addColorStop(1, '#08131e')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 512)

  // Soft aurora / nebula ribbon
  const rad = ctx.createRadialGradient(256, 170, 12, 256, 190, 230)
  rad.addColorStop(0, glow + '99')
  rad.addColorStop(0.55, glow + '24')
  rad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = rad
  ctx.fillRect(0, 0, 512, 360)

  // Stars
  for (let i = 0; i < 64; i++) {
    const x = ((i * 97 + kind * 53) % 480) + 16
    const y = ((i * 61 + kind * 29) % 280) + 16
    const r = (i % 4 === 0 ? 2.2 : 1.1)
    ctx.fillStyle = `rgba(255,250,235,${0.35 + (i % 5) * 0.13})`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    ctx.fill()
  }

  // Moon or star emblem
  ctx.fillStyle = '#fff3d2'
  ctx.beginPath()
  ctx.arc(130 + (kind % 3) * 125, 118, 28, 0, TAU)
  ctx.fill()
  if (kind % 2 === 0) {
    ctx.fillStyle = top
    ctx.beginPath()
    ctx.arc(144 + (kind % 3) * 125, 110, 25, 0, TAU)
    ctx.fill()
  }

  // Snowy mountains
  ctx.fillStyle = '#122739'
  ctx.beginPath()
  ctx.moveTo(0, 390)
  ctx.lineTo(115, 255)
  ctx.lineTo(220, 340)
  ctx.lineTo(350, 232)
  ctx.lineTo(512, 365)
  ctx.lineTo(512, 512)
  ctx.lineTo(0, 512)
  ctx.closePath()
  ctx.fill()

  // Foreground snow slope & silhouettes
  ctx.fillStyle = '#091926'
  ctx.beginPath()
  ctx.moveTo(0, 392)
  ctx.quadraticCurveTo(256, 355, 512, 405)
  ctx.lineTo(512, 512)
  ctx.lineTo(0, 512)
  ctx.closePath()
  ctx.fill()

  // Mini pine trees
  const drawPine = (x, y, h) => {
    ctx.fillStyle = '#0e2c36'
    ctx.beginPath()
    ctx.moveTo(x, y - h)
    ctx.lineTo(x - h * 0.34, y)
    ctx.lineTo(x + h * 0.34, y)
    ctx.closePath()
    ctx.fill()
  }
  drawPine(95, 415, 72)
  drawPine(145, 422, 54)
  drawPine(390, 418, 82)
  drawPine(438, 425, 58)

  // Warm cabin window for kind 2
  if (kind === 2) {
    ctx.fillStyle = '#1a1a24'
    ctx.fillRect(222, 356, 68, 46)
    ctx.beginPath()
    ctx.moveTo(210, 358)
    ctx.lineTo(256, 326)
    ctx.lineTo(302, 358)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#ffd166'
    ctx.fillRect(240, 372, 12, 14)
    ctx.fillRect(260, 372, 12, 14)
  }

  // Subtle gold inner border & caption
  ctx.strokeStyle = 'rgba(246, 200, 115, 0.45)'
  ctx.lineWidth = 4
  ctx.strokeRect(18, 18, 476, 476)

  ctx.fillStyle = 'rgba(255, 240, 208, 0.88)'
  ctx.font = '600 22px "Noto Serif SC", Georgia, serif'
  ctx.textAlign = 'center'
  ctx.fillText(caption, 256, 468)

  return { canvas: c, url: c.toDataURL('image/jpeg', 0.88) }
}

export function getDefaultArtItems() {
  const labels = ['极光之夜', '星辰许愿', '雪夜木屋', '冬日暖礼', '冬松月影']
  return labels.map((label, idx) => {
    const { canvas, url } = drawDefaultCard(idx)
    return {
      id: `default-${idx}`,
      name: label,
      url,
      canvas,
      isDefault: true,
    }
  })
}

// IndexedDB helpers for persistent user photos
function openDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('No IndexedDB'))
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function loadUserPhotos() {
  try {
    const db = await openDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).getAll()
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => a.createdAt - b.createdAt))
      req.onerror = () => reject(req.error)
    })
  } catch {
    return []
  }
}

export async function saveUserPhoto(file) {
  const dataUrl = await resizeImageFile(file, 960)
  const item = {
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: file.name.replace(/\.[^.]+$/, '').slice(0, 28) || '回忆照片',
    url: dataUrl,
    isDefault: false,
    createdAt: Date.now(),
  }
  try {
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(item)
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // fallback in-memory for current session
  }
  return item
}

export async function deleteUserPhoto(id) {
  try {
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // ignore
  }
}

function resizeImageFile(file, maxSide) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const side = Math.min(maxSide, Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = side
      canvas.height = side
      const ctx = canvas.getContext('2d')
      // Center-crop square with subtle polaroid warmth
      const minDim = Math.min(img.width, img.height)
      const sx = (img.width - minDim) / 2
      const sy = (img.height - minDim) / 2
      ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, side, side)
      resolve(canvas.toDataURL('image/jpeg', 0.86))
    }
    img.onerror = err => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })
}

// 3D Brushed Gold Metal Frame Geometry & Environment
function roundedOutline(path, width, height, radius) {
  const x = width / 2
  const y = height / 2
  path.moveTo(-x + radius, -y)
  path.lineTo(x - radius, -y)
  path.quadraticCurveTo(x, -y, x, -y + radius)
  path.lineTo(x, y - radius)
  path.quadraticCurveTo(x, y, x - radius, y)
  path.lineTo(-x + radius, y)
  path.quadraticCurveTo(-x, y, -x, y - radius)
  path.lineTo(-x, -y + radius)
  path.quadraticCurveTo(-x, -y, -x + radius, -y)
  return path
}

function metalRing(width, height, opening, depth, bevel, z) {
  const shape = roundedOutline(new T.Shape(), width, height, 0.044)
  shape.holes.push(roundedOutline(new T.Path(), opening, opening, 0.024))
  const ring = new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 4,
  })
  ring.translate(0, 0, z)
  return ring
}

function frameEnvironment(renderer) {
  const pmrem = new T.PMREMGenerator(renderer)
  const studio = new T.Scene()
  studio.background = new T.Color('#0a111c')
  const panel = (width, height, position, color, power) => {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(width, height),
      new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }),
    )
    mesh.position.set(...position)
    mesh.lookAt(0, 0, 0)
    studio.add(mesh)
  }
  panel(7.2, 3.4, [-4.6, 2.7, 5.4], '#fff2d8', 5.2)
  panel(4.4, 5.6, [5.1, 0.9, 4.4], '#cfe2ff', 2.2)
  panel(0.62, 7.4, [-1.1, 3.4, -4.9], '#ffffff', 8.5)
  panel(6.4, 1.1, [0, -3.9, 2.7], '#ffd6a1', 2.8)
  const texture = pmrem.fromScene(studio, 0.015).texture
  studio.traverse(o => {
    o.geometry?.dispose()
    o.material?.dispose()
  })
  pmrem.dispose()
  return texture
}

function brushedMetal() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#8f8f8f'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 4500; i++) {
    const v = 95 + Math.floor(Math.random() * 110)
    ctx.fillStyle = `rgba(${v},${v},${v},0.22)`
    ctx.fillRect(0, Math.random() * 256, 256, 1)
  }
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(2, 2)
  return tex
}

function createFrameFactory(renderer) {
  const envMap = frameEnvironment(renderer)
  const brushed = brushedMetal()
  const rail = metalRing(1.38, 1.38, 1.19, 0.10, 0.025, -0.05)
  const lip = metalRing(1.22, 1.22, 1.16, 0.02, 0.008, 0.054)
  const plate = new T.BoxGeometry(1.20, 1.20, 0.088)
  const artPlane = new T.PlaneGeometry(1.16, 1.16)
  const gold = new T.MeshPhysicalMaterial({
    color: '#e8bf84',
    metalness: 1,
    roughness: 0.32,
    roughnessMap: brushed,
    envMap,
    envMapIntensity: 3.0,
    clearcoat: 0.65,
    clearcoatRoughness: 0.08,
  })
  const polished = new T.MeshPhysicalMaterial({
    color: '#fff1cc',
    metalness: 1,
    roughness: 0.06,
    envMap,
    envMapIntensity: 3.8,
  })
  const backing = new T.MeshStandardMaterial({
    color: '#252b32',
    metalness: 0.9,
    roughness: 0.32,
    envMap,
    envMapIntensity: 1.6,
  })

  return {
    make() {
      const pivot = new T.Group()
      const box = new T.Mesh(plate, backing)
      const art = new T.Mesh(artPlane, new T.MeshBasicMaterial({ color: '#d8cfb8', toneMapped: false, fog: false }))
      art.position.z = 0.054
      pivot.add(new T.Mesh(rail, gold), new T.Mesh(lip, polished), box, art)
      return { pivot, box, art }
    },
    dispose() {
      for (const r of [rail, lip, plate, artPlane, gold, polished, backing, brushed, envMap]) r.dispose()
    },
  }
}

export function makeGallery(renderer) {
  const root = new T.Group()
  const cards = new Map()
  const order = []
  const ray = new T.Raycaster()
  const pointer = new T.Vector2()
  const desired = new T.Vector3()
  const desiredQuat = new T.Quaternion()
  const invRootQuat = new T.Quaternion()
  const factory = createFrameFactory(renderer)
  const loader = new T.TextureLoader()
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy()

  let hitTargets = []
  let focusedId = null
  let focusTimer = 0
  let summonCursor = 0

  function rebuildTargets() {
    hitTargets = Array.from(cards.values()).map(c => c.box)
  }

  function update(items) {
    const validIds = new Set(items.map(i => i.id))
    for (const [id, card] of cards) {
      if (validIds.has(id)) continue
      root.remove(card.group)
      card.art.material.map?.dispose()
      card.art.material.dispose()
      cards.delete(id)
      if (focusedId === id) focusedId = null
    }
    order.length = 0
    items.forEach((item, idx) => {
      order.push(item.id)
      if (cards.has(item.id)) {
        // Recompute balanced orbit slot
        const card = cards.get(item.id)
        const angle = (idx / Math.max(1, items.length)) * TAU + 0.42
        const r = 7.6 + (idx % 3) * 0.65
        card.home.set(Math.sin(angle) * r, -3.2 + ((idx * 5) % 8) * 0.82, Math.cos(angle) * r)
        card.angle = angle
        card.index = idx
        return
      }
      const angle = (idx / Math.max(1, items.length)) * TAU + 0.42
      const r = 7.6 + (idx % 3) * 0.65
      const home = new T.Vector3(Math.sin(angle) * r, -3.2 + ((idx * 5) % 8) * 0.82, Math.cos(angle) * r)
      const group = new T.Group()
      group.position.copy(home)
      group.scale.setScalar(0.88)
      const frame = factory.make()
      frame.box.userData.id = item.id
      group.add(frame.pivot)
      root.add(group)

      if (item.canvas) {
        const tex = new T.CanvasTexture(item.canvas)
        tex.colorSpace = T.SRGBColorSpace
        tex.anisotropy = maxAnisotropy
        frame.art.material.map = tex
        frame.art.material.color.set('#ffffff')
        frame.art.material.needsUpdate = true
      } else {
        loader.load(item.url, tex => {
          if (!cards.has(item.id)) {
            tex.dispose()
            return
          }
          tex.colorSpace = T.SRGBColorSpace
          tex.anisotropy = maxAnisotropy
          frame.art.material.map = tex
          frame.art.material.color.set('#ffffff')
          frame.art.material.needsUpdate = true
        })
      }

      cards.set(item.id, {
        ...frame,
        id: item.id,
        name: item.name,
        group,
        home,
        angle,
        index: idx,
      })
    })
    rebuildTargets()
  }

  function focus(id, autoReleaseSec = 0) {
    if (!id || !cards.has(id)) {
      focusedId = null
      focusTimer = 0
      return null
    }
    focusedId = id
    focusTimer = autoReleaseSec
    return cards.get(id)?.name || null
  }

  function summonNext(autoReleaseSec = 5.5) {
    if (order.length === 0) return null
    const id = order[summonCursor % order.length]
    summonCursor++
    return focus(id, autoReleaseSec)
  }

  function clearFocus() {
    focusedId = null
    focusTimer = 0
  }

  function pick(camera, ndcX, ndcY) {
    if (hitTargets.length === 0) return null
    pointer.set(ndcX, ndcY)
    ray.setFromCamera(pointer, camera)
    const hits = ray.intersectObjects(hitTargets, false)
    if (hits.length > 0) {
      const id = hits[0].object.userData.id
      if (focusedId === id) {
        clearFocus()
        return { toggledOff: true, id }
      }
      focus(id, 0)
      return { toggledOff: false, id, name: cards.get(id)?.name }
    }
    if (focusedId) {
      clearFocus()
      return { toggledOff: true, id: null }
    }
    return null
  }

  function hoverCheck(camera, ndcX, ndcY) {
    if (hitTargets.length === 0) return false
    pointer.set(ndcX, ndcY)
    ray.setFromCamera(pointer, camera)
    return ray.intersectObjects(hitTargets, false).length > 0
  }

  function frame(camera, time, dt, spread, heart) {
    if (focusTimer > 0) {
      focusTimer -= dt
      if (focusTimer <= 0) {
        focusedId = null
        focusTimer = 0
      }
    }

    root.updateMatrixWorld()
    invRootQuat.copy(root.getWorldQuaternion(new T.Quaternion())).invert()
    const camDir = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
    const focusWorldPos = camera.position.clone().addScaledVector(camDir, 8.8)
    const focusLocalPos = root.worldToLocal(focusWorldPos.clone())
    const focusLocalQuat = invRootQuat.clone().multiply(camera.quaternion)

    for (const card of cards.values()) {
      const isFocused = card.id === focusedId
      if (isFocused) {
        desired.copy(focusLocalPos)
        card.group.position.lerp(desired, 1 - Math.exp(-dt * 8.5))
        card.group.quaternion.slerp(focusLocalQuat, 1 - Math.exp(-dt * 8.5))
        const targetScale = 2.45
        card.group.scale.setScalar(T.MathUtils.damp(card.group.scale.x, targetScale, 8.5, dt))
      } else {
        const radialBoost = 1 + spread * 0.42 + heart * 0.35
        desired.set(
          card.home.x * radialBoost,
          card.home.y + Math.sin(time * 0.85 + card.index * 1.4) * 0.38,
          card.home.z * radialBoost,
        )
        card.group.position.lerp(desired, 1 - Math.exp(-dt * 5.2))
        // Face outward gently around the tree
        const outwardYaw = Math.atan2(card.group.position.x, card.group.position.z)
        desiredQuat.setFromEuler(new T.Euler(Math.sin(time * 0.6 + card.index) * 0.08, outwardYaw, 0))
        card.group.quaternion.slerp(desiredQuat, 1 - Math.exp(-dt * 5.2))
        const idleScale = focusedId ? 0.62 : 0.88
        card.group.scale.setScalar(T.MathUtils.damp(card.group.scale.x, idleScale, 6.0, dt))
      }
    }
  }

  return {
    root,
    update,
    focus,
    summonNext,
    clearFocus,
    pick,
    hoverCheck,
    frame,
    getFocusedId: () => focusedId,
    dispose() {
      for (const card of cards.values()) {
        card.art.material.map?.dispose()
        card.art.material.dispose()
      }
      cards.clear()
      factory.dispose()
    },
  }
}
