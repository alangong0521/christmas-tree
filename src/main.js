import './styles.css'
import { AURORA_THEMES, DEFAULT_CONFIG, STYLE_PRESETS, loadConfig, saveConfig } from './config.js'
import { createWorld } from './scene/world.js'
import { getDefaultArtItems, loadUserPhotos, saveUserPhoto, deleteUserPhoto } from './scene/gallery.js'
import { MusicEngine, BUILTIN_TRACKS } from './audio/music.js'
import { GestureManager } from './gestures/GestureManager.js'
import { ICONS } from './ui/icons.js'

const lite = new URLSearchParams(location.search).has('lite')
let config = loadConfig()
let userPhotos = []
const defaultArts = getDefaultArtItems()
let activeDrawer = null // 'settings' | 'gallery' | 'blessing' | 'gesture' | 'guide' | null
let zenMode = false

const app = document.getElementById('app')
app.innerHTML = `
  <div class="stage" id="stage"></div>
  <div class="hud" id="hud">
    <section class="hero-card hud-item">
      <div class="brand hide-in-zen">
        <span class="brand-mark">${ICONS.snowflake}</span>
        <span>Aurora <em>Wish</em></span>
      </div>
      <h1 class="hero-title" id="hero-title"></h1>
      <div class="hero-recipient" id="hero-recipient" style="display:none"></div>
      <p class="hero-message" id="hero-message"></p>
      <div class="hero-meta hide-in-zen">
        <div class="countdown-box" id="countdown-box">
          <div class="countdown-label" id="cd-label">—— 距离圣诞节 ——</div>
          <div class="countdown-grid" id="cd-grid">
            <div class="cd-cell"><strong id="cd-d">00</strong><span>天</span></div>
            <div class="cd-sep"></div>
            <div class="cd-cell"><strong id="cd-h">00</strong><span>时</span></div>
            <div class="cd-sep"></div>
            <div class="cd-cell"><strong id="cd-m">00</strong><span>分</span></div>
            <div class="cd-sep"></div>
            <div class="cd-cell"><strong id="cd-s">00</strong><span>秒</span></div>
          </div>
        </div>
        <button class="btn-ghost" id="btn-blessing">${ICONS.pen}<span>定制祝福</span></button>
      </div>
    </section>

    <div class="top-right hud-item hide-in-zen">
      <div class="status-pill">
        <span class="status-dot" id="status-dot"></span>
        <span id="status-text">圣诞树 · 静待星光</span>
      </div>
      <button class="icon-pill" id="btn-music" title="播放 / 暂停音乐">
        <span id="music-icon">${ICONS.play}</span>
        <span class="track-name" id="music-title">平安夜 · 八音盒</span>
      </button>
      <button class="icon-pill" id="btn-zen" title="隐藏界面 (H / Esc)">
        ${ICONS.eyeOff}
        <span>纯净视图</span>
      </button>
    </div>

    <aside class="right-dock hud-item hide-in-zen">
      <button class="dock-btn" data-drawer="settings">${ICONS.sliders}<span>圣诞布置</span></button>
      <button class="dock-btn" data-drawer="gallery">${ICONS.image}<span>回忆相册</span></button>
      <button class="dock-btn" data-drawer="gesture">${ICONS.hand}<span>手势控制</span></button>
    </aside>

    <nav class="mode-dock hud-item hide-in-zen" aria-label="形态切换">
      <button class="mode-btn active" data-mode="tree">${ICONS.tree}<span>圣诞树</span></button>
      <button class="mode-btn" data-mode="burst">${ICONS.sparkles}<span>星光爆散</span></button>
      <button class="mode-btn heart-btn" data-mode="heart">${ICONS.heart}<span>3D 爱心</span></button>
      <button class="mode-btn" id="btn-summon-photo">${ICONS.image}<span>看照片</span></button>
    </nav>

    <div class="bottom-hint hide-in-zen">
      <span>拖动旋转 · 滚轮缩放 · 长按画面绽放星光 · 点击相框放大</span>
    </div>

    <button class="icon-pill help-btn hud-item hide-in-zen" data-drawer="guide">
      ${ICONS.help}<span>操作指南</span>
    </button>

    <button class="zen-restore" id="btn-zen-restore">点击或按 Esc 恢复界面</button>

    <div class="camera-pip hud-item hide-in-zen" id="camera-pip">
      <video id="camera-video" playsinline muted></video>
      <div class="camera-pip-bar">
        <span id="gesture-live-label">等待手势…</span>
        <button id="btn-pip-toggle">收起</button>
      </div>
    </div>

    <div class="drawer hud-item hide-in-zen" id="drawer">
      <div class="drawer-header">
        <h3 id="drawer-title">圣诞布置</h3>
        <button class="close-btn" id="drawer-close">${ICONS.close}</button>
      </div>
      <div class="drawer-body" id="drawer-body"></div>
    </div>
  </div>
  <div class="toast" id="toast"></div>
`

// Toast helper
const toastEl = document.getElementById('toast')
let toastTimer = null
function showToast(msg) {
  toastEl.textContent = msg
  toastEl.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600)
}

// Render Hero Text
function renderHero() {
  const titleEl = document.getElementById('hero-title')
  const parts = (config.title || 'Merry Christmas').trim().split(/\s+/)
  if (parts.length >= 2) {
    const last = parts.pop()
    titleEl.innerHTML = `${escapeHtml(parts.join(' '))} <span class="accent-word">${escapeHtml(last)}</span>`
  } else {
    titleEl.textContent = config.title || 'Merry Christmas'
  }
  const recEl = document.getElementById('hero-recipient')
  if (config.recipient && config.recipient.trim()) {
    recEl.style.display = 'block'
    recEl.textContent = `To ${config.recipient.trim()}`
  } else {
    recEl.style.display = 'none'
  }
  document.getElementById('hero-message').textContent = config.message || ''
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))
}

// Live Christmas Countdown
function updateCountdown() {
  const now = new Date()
  const year = now.getFullYear()
  const isChristmasDay = now.getMonth() === 11 && now.getDate() === 25
  const label = document.getElementById('cd-label')
  const grid = document.getElementById('cd-grid')
  if (isChristmasDay) {
    label.textContent = '✨ 今天就是圣诞节 ✨'
    grid.innerHTML = '<div style="font-family:var(--serif);font-size:18px;color:var(--gold);padding:2px 8px">圣诞快乐 · Merry Christmas!</div>'
    return
  }
  let target = new Date(year, 11, 25, 0, 0, 0)
  if (now >= target) target = new Date(year + 1, 11, 25, 0, 0, 0)
  const diff = Math.max(0, Math.floor((target - now) / 1000))
  const d = Math.floor(diff / 86400)
  const h = Math.floor((diff % 86400) / 3600)
  const m = Math.floor((diff % 3600) / 60)
  const s = diff % 60
  const pad = n => String(n).padStart(2, '0')
  const dEl = document.getElementById('cd-d')
  if (dEl) {
    dEl.textContent = pad(d)
    document.getElementById('cd-h').textContent = pad(h)
    document.getElementById('cd-m').textContent = pad(m)
    document.getElementById('cd-s').textContent = pad(s)
  }
}

// Music Engine
const music = new MusicEngine({
  track: config.musicTrack,
  onStateChange: ({ playing, title }) => {
    const btn = document.getElementById('btn-music')
    btn.classList.toggle('active', playing)
    document.getElementById('music-icon').innerHTML = playing ? ICONS.pause : ICONS.play
    document.getElementById('music-title').textContent = title
  },
})

// 3D World
const world = createWorld(document.getElementById('stage'), {
  lite,
  config,
  getAudioLevel: () => music.getLevel(),
  onModeChange: mode => {
    document.querySelectorAll('.mode-btn[data-mode]').forEach(b => {
      b.classList.toggle('active', b.dataset.mode === mode)
    })
    const dot = document.getElementById('status-dot')
    const txt = document.getElementById('status-text')
    dot.className = 'status-dot' + (mode === 'burst' ? ' burst' : mode === 'heart' ? ' heart' : '')
    txt.textContent = mode === 'burst' ? '星光爆散 · 漫天星尘' : mode === 'heart' ? '3D 爱心 · 心愿凝聚' : '圣诞树 · 静待星光'
  },
  onFocusChange: name => {
    if (name) showToast(`回忆相框：${name}（点击空白处收起）`)
  },
})

function syncGalleryPhotos() {
  const combined = [...userPhotos, ...(config.showDefaultArt ? defaultArts : [])]
  world.setPhotos(combined)
}

// Gesture Manager
const videoEl = document.getElementById('camera-video')
const pipEl = document.getElementById('camera-pip')
const gestureLabelEl = document.getElementById('gesture-live-label')
let gestureStatus = { state: 'off', message: '未开启摄像头' }

const gestures = new GestureManager(videoEl, {
  onStatus: (state, message) => {
    gestureStatus = { state, message }
    pipEl.classList.toggle('visible', state === 'on')
    if (state === 'error' || state === 'on') showToast(message)
    if (activeDrawer === 'gesture') renderDrawer()
  },
  onGestureLabel: label => {
    gestureLabelEl.textContent = label
  },
  onMotion: motion => {
    world.applyGestureMotion(motion)
  },
  onAction: action => {
    if (action === 'tree' || action === 'burst' || action === 'heart') {
      if (world.getMode() !== action) world.setMode(action)
    } else if (action === 'photo') {
      const name = world.summonNextPhoto(5.5)
      if (!name) showToast('相册暂无照片')
    } else if (action === 'dismiss-photo') {
      world.clearPhotoFocus()
    }
  },
})

document.getElementById('btn-pip-toggle').addEventListener('click', () => {
  pipEl.classList.toggle('collapsed')
  document.getElementById('btn-pip-toggle').textContent = pipEl.classList.contains('collapsed') ? '展开' : '收起'
})

// Config update helper
function patchConfig(partial) {
  config = { ...config, ...partial }
  saveConfig(config)
  world.updateConfig(config)
  renderHero()
  syncGalleryPhotos()
}

// Drawer Renderer
const drawerEl = document.getElementById('drawer')
const drawerTitleEl = document.getElementById('drawer-title')
const drawerBodyEl = document.getElementById('drawer-body')

function openDrawer(name) {
  if (activeDrawer === name) {
    closeDrawer()
    return
  }
  activeDrawer = name
  document.querySelectorAll('.dock-btn[data-drawer]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.drawer === name)
  })
  renderDrawer()
  drawerEl.classList.add('open')
}

function closeDrawer() {
  activeDrawer = null
  drawerEl.classList.remove('open')
  document.querySelectorAll('.dock-btn[data-drawer]').forEach(btn => btn.classList.remove('active'))
}

function renderDrawer() {
  if (!activeDrawer) return

  if (activeDrawer === 'settings') {
    drawerTitleEl.textContent = '圣诞布置与音乐'
    drawerBodyEl.innerHTML = `
      <div>
        <div class="section-label"><span>一键主题风格</span></div>
        <div class="preset-grid">
          ${STYLE_PRESETS.map((p, idx) => `
            <button class="preset-btn ${config.auroraTheme === p.auroraTheme && config.primary === p.primary ? 'active' : ''}" data-preset="${idx}">
              <span class="swatch-dot" style="background:${AURORA_THEMES[p.auroraTheme].swatch}"></span>
              <span>${p.name}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div>
        <div class="section-label"><span>极光夜空配色</span></div>
        <div class="preset-grid">
          ${Object.values(AURORA_THEMES).map(t => `
            <button class="preset-btn ${config.auroraTheme === t.id ? 'active' : ''}" data-aurora="${t.id}">
              <span class="swatch-dot" style="background:${t.swatch}"></span>
              <span>${t.label}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="range-row">
        <div class="section-label"><span>极光亮度</span><span id="val-aurora">${Math.round(config.auroraIntensity * 100)}%</span></div>
        <input type="range" id="in-aurora" min="0.2" max="1.6" step="0.05" value="${config.auroraIntensity}" />
      </div>

      <div class="range-row">
        <div class="section-label"><span>粒子数量（星尘 / 3D爱心）</span><span id="val-particles">${config.particles}</span></div>
        <input type="range" id="in-particles" min="1500" max="7500" step="250" value="${config.particles}" />
      </div>

      <div class="range-row">
        <div class="section-label"><span>彩球数量</span><span id="val-bells">${config.bells}</span></div>
        <input type="range" id="in-bells" min="0" max="260" step="5" value="${config.bells}" />
      </div>

      <div class="range-row">
        <div class="section-label"><span>树下礼盒数量</span><span id="val-boxes">${config.boxes}</span></div>
        <input type="range" id="in-boxes" min="0" max="140" step="2" value="${config.boxes}" />
      </div>

      <div class="range-row">
        <div class="section-label"><span>飘雪密度</span><span id="val-snow">${Math.round(config.snowDensity * 100)}%</span></div>
        <input type="range" id="in-snow" min="0" max="1" step="0.05" value="${config.snowDensity}" />
      </div>

      <label class="toggle-row">
        <span>夜空流星效果</span>
        <input type="checkbox" id="in-meteors" ${config.meteors ? 'checked' : ''} />
      </label>

      <div>
        <div class="section-label"><span>自定义树体配色</span></div>
        <div class="color-grid">
          <label class="color-item"><span>星尘主色</span><input type="color" id="c-primary" value="${config.primary}" /></label>
          <label class="color-item"><span>星尘点缀</span><input type="color" id="c-accent" value="${config.accent}" /></label>
          <label class="color-item"><span>彩球主色</span><input type="color" id="c-bell" value="${config.bellColor}" /></label>
          <label class="color-item"><span>礼盒红</span><input type="color" id="c-box1" value="${config.box1}" /></label>
        </div>
      </div>

      <div>
        <div class="section-label"><span>背景音乐（驱动灯光律动）</span></div>
        <div class="preset-grid" style="margin-bottom:8px">
          ${BUILTIN_TRACKS.map(t => `
            <button class="preset-btn ${music.mode === 'synth' && music.track === t.id ? 'active' : ''}" data-track="${t.id}">
              <span>${t.label.split(' · ')[0]}</span>
            </button>
          `).join('')}
        </div>
        <label class="secondary-btn" style="cursor:pointer">
          ${ICONS.upload}<span>上传本地音乐 (MP3 / WAV / M4A)</span>
          <input type="file" id="in-audio" accept="audio/*" hidden />
        </label>
      </div>

      <button class="secondary-btn" id="btn-reset-cfg">恢复默认布置</button>
    `

    drawerBodyEl.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = STYLE_PRESETS[Number(btn.dataset.preset)]
        patchConfig({
          auroraTheme: p.auroraTheme,
          primary: p.primary,
          accent: p.accent,
          bellColor: p.bellColor,
          box1: p.box1,
          box2: p.box2,
        })
        renderDrawer()
      })
    })
    drawerBodyEl.querySelectorAll('[data-aurora]').forEach(btn => {
      btn.addEventListener('click', () => {
        patchConfig({ auroraTheme: btn.dataset.aurora })
        renderDrawer()
      })
    })
    drawerBodyEl.querySelector('#in-aurora').addEventListener('input', e => {
      const v = Number(e.target.value)
      drawerBodyEl.querySelector('#val-aurora').textContent = `${Math.round(v * 100)}%`
      patchConfig({ auroraIntensity: v })
    })
    drawerBodyEl.querySelector('#in-particles').addEventListener('change', e => {
      patchConfig({ particles: Number(e.target.value) })
    })
    drawerBodyEl.querySelector('#in-particles').addEventListener('input', e => {
      drawerBodyEl.querySelector('#val-particles').textContent = e.target.value
    })
    drawerBodyEl.querySelector('#in-bells').addEventListener('input', e => {
      const v = Number(e.target.value)
      drawerBodyEl.querySelector('#val-bells').textContent = v
      patchConfig({ bells: v })
    })
    drawerBodyEl.querySelector('#in-boxes').addEventListener('input', e => {
      const v = Number(e.target.value)
      drawerBodyEl.querySelector('#val-boxes').textContent = v
      patchConfig({ boxes: v })
    })
    drawerBodyEl.querySelector('#in-snow').addEventListener('input', e => {
      const v = Number(e.target.value)
      drawerBodyEl.querySelector('#val-snow').textContent = `${Math.round(v * 100)}%`
      patchConfig({ snowDensity: v })
    })
    drawerBodyEl.querySelector('#in-meteors').addEventListener('change', e => {
      patchConfig({ meteors: e.target.checked })
    })
    drawerBodyEl.querySelector('#c-primary').addEventListener('change', e => patchConfig({ primary: e.target.value }))
    drawerBodyEl.querySelector('#c-accent').addEventListener('change', e => patchConfig({ accent: e.target.value }))
    drawerBodyEl.querySelector('#c-bell').addEventListener('input', e => patchConfig({ bellColor: e.target.value }))
    drawerBodyEl.querySelector('#c-box1').addEventListener('input', e => patchConfig({ box1: e.target.value }))
    drawerBodyEl.querySelectorAll('[data-track]').forEach(btn => {
      btn.addEventListener('click', () => {
        music.setTrack(btn.dataset.track)
        if (!music.playing) music.play()
        patchConfig({ musicTrack: btn.dataset.track })
        renderDrawer()
      })
    })
    drawerBodyEl.querySelector('#in-audio').addEventListener('change', e => {
      const file = e.target.files?.[0]
      if (file) {
        music.uploadFile(file)
        showToast(`已载入音乐：${file.name}`)
        renderDrawer()
      }
    })
    drawerBodyEl.querySelector('#btn-reset-cfg').addEventListener('click', () => {
      patchConfig({ ...DEFAULT_CONFIG, title: config.title, recipient: config.recipient, message: config.message })
      showToast('已恢复默认圣诞布置')
      renderDrawer()
    })
  } else if (activeDrawer === 'gallery') {
    drawerTitleEl.textContent = '回忆相册（3D 金属相框）'
    const allItems = [...userPhotos, ...(config.showDefaultArt ? defaultArts : [])]
    drawerBodyEl.innerHTML = `
      <label class="primary-btn" style="cursor:pointer">
        ${ICONS.upload}<span>上传本地照片（保存在当前浏览器）</span>
        <input type="file" id="in-photos" accept="image/jpeg,image/png,image/webp" multiple hidden />
      </label>

      <label class="toggle-row">
        <span>展示内置冬日艺术插画</span>
        <input type="checkbox" id="in-default-art" ${config.showDefaultArt ? 'checked' : ''} />
      </label>

      <div class="section-label">
        <span>点击缩略图拉近预览（共 ${allItems.length} 张）</span>
      </div>

      <div class="photo-grid">
        ${allItems.map(item => `
          <div class="photo-card" data-photo-id="${item.id}" title="${escapeHtml(item.name)}">
            <img src="${item.url}" alt="${escapeHtml(item.name)}" />
            ${!item.isDefault ? `<button class="photo-del" data-del-id="${item.id}" title="删除">${ICONS.trash}</button>` : ''}
          </div>
        `).join('')}
      </div>
    `

    drawerBodyEl.querySelector('#in-photos').addEventListener('change', async e => {
      const files = Array.from(e.target.files || []).slice(0, 12)
      if (!files.length) return
      showToast(`正在处理 ${files.length} 张照片…`)
      for (const f of files) {
        try {
          const item = await saveUserPhoto(f)
          userPhotos.push(item)
        } catch {
          // skip unreadable file
        }
      }
      syncGalleryPhotos()
      renderDrawer()
      showToast(`已添加到圣诞树 3D 相框`)
    })

    drawerBodyEl.querySelector('#in-default-art').addEventListener('change', e => {
      patchConfig({ showDefaultArt: e.target.checked })
      renderDrawer()
    })

    drawerBodyEl.querySelectorAll('.photo-card').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('.photo-del')) return
        world.focusPhoto(card.dataset.photoId)
      })
    })

    drawerBodyEl.querySelectorAll('.photo-del').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation()
        const id = btn.dataset.delId
        await deleteUserPhoto(id)
        userPhotos = userPhotos.filter(p => p.id !== id)
        syncGalleryPhotos()
        renderDrawer()
      })
    })
  } else if (activeDrawer === 'blessing') {
    drawerTitleEl.textContent = '定制名字与圣诞祝福'
    drawerBodyEl.innerHTML = `
      <div class="field-group">
        <label>主标题</label>
        <input class="text-input" id="f-title" value="${escapeHtml(config.title)}" maxlength="40" placeholder="Merry Christmas" />
      </div>
      <div class="field-group">
        <label>收信人 / 署名（选填）</label>
        <input class="text-input" id="f-recipient" value="${escapeHtml(config.recipient)}" maxlength="32" placeholder="例如：亲爱的你 / Alan" />
      </div>
      <div class="field-group">
        <label>祝福语</label>
        <textarea class="text-area" id="f-message" maxlength="160" placeholder="写下你的圣诞祝福…">${escapeHtml(config.message)}</textarea>
      </div>
      <button class="primary-btn" id="btn-save-blessing">保存并应用</button>
    `
    drawerBodyEl.querySelector('#btn-save-blessing').addEventListener('click', () => {
      patchConfig({
        title: drawerBodyEl.querySelector('#f-title').value.trim() || 'Merry Christmas',
        recipient: drawerBodyEl.querySelector('#f-recipient').value.trim(),
        message: drawerBodyEl.querySelector('#f-message').value.trim(),
      })
      showToast('祝福语已保存')
      closeDrawer()
    })
  } else if (activeDrawer === 'gesture') {
    drawerTitleEl.textContent = '摄像头手势控制'
    const isOn = gestureStatus.state === 'on'
    const isLoading = gestureStatus.state === 'loading'
    drawerBodyEl.innerHTML = `
      <div class="section-label"><span>当前状态：${escapeHtml(gestureStatus.message)}</span></div>
      <button class="primary-btn" id="btn-toggle-cam" ${isLoading ? 'disabled' : ''}>
        ${ICONS.hand}<span>${isOn ? '关闭摄像头手势' : isLoading ? '正在加载模型…' : '开启摄像头手势'}</span>
      </button>
      <p style="font-size:12px;color:var(--muted);line-height:1.5">
        所有视频画面仅在你的浏览器本地由 MediaPipe 实时推理，不会上传任何画面数据。
      </p>
      <div class="guide-list">
        <div class="guide-item"><span class="guide-key">✊ 握拳</span><span>聚合为 3D 圣诞树</span></div>
        <div class="guide-item"><span class="guide-key">🖐 五指张开</span><span>绽放漫天星光粒子</span></div>
        <div class="guide-item"><span class="guide-key">🫰 手指比心</span><span>凝聚跳动的 3D 粒子爱心</span></div>
        <div class="guide-item"><span class="guide-key">🤏 拇指食指捏合</span><span>召唤下一张 3D 回忆照片</span></div>
        <div class="guide-item"><span class="guide-key">👋 左右移动手掌</span><span>带动圣诞树、星光与爱心一起旋转</span></div>
        <div class="guide-item"><span class="guide-key">🖐 张掌左右一挥</span><span>关闭已打开的照片</span></div>
        <div class="guide-item"><span class="guide-key">↔ 手掌靠近/远离</span><span>平滑缩放距离</span></div>
      </div>
    `
    drawerBodyEl.querySelector('#btn-toggle-cam').addEventListener('click', () => {
      if (isOn) gestures.stop()
      else gestures.start()
    })
  } else if (activeDrawer === 'guide') {
    drawerTitleEl.textContent = '交互与快捷键指南'
    drawerBodyEl.innerHTML = `
      <div class="guide-list">
        <div class="guide-item"><span class="guide-key">鼠标拖动 / 双指</span><span>360° 旋转与滚轮缩放视角</span></div>
        <div class="guide-item"><span class="guide-key">长按画面</span><span>松针溶解，瞬时绽放星光</span></div>
        <div class="guide-item"><span class="guide-key">点击 3D 相框</span><span>平滑拉近放大照片，再次点击收起</span></div>
        <div class="guide-item"><span class="guide-key">快捷键 1 / 2 / 3</span><span>切换 圣诞树 / 星光爆散 / 3D 爱心</span></div>
        <div class="guide-item"><span class="guide-key">快捷键 Space</span><span>播放 / 暂停八音盒音乐</span></div>
        <div class="guide-item"><span class="guide-key">快捷键 P</span><span>召唤下一张回忆相框</span></div>
        <div class="guide-item"><span class="guide-key">快捷键 H / Esc</span><span>切换纯净视图 / 关闭面板</span></div>
      </div>
    `
  }
}

// Wire top-level buttons
document.getElementById('btn-blessing').addEventListener('click', () => openDrawer('blessing'))
document.getElementById('drawer-close').addEventListener('click', closeDrawer)
document.querySelectorAll('[data-drawer]').forEach(btn => {
  btn.addEventListener('click', () => openDrawer(btn.dataset.drawer))
})
document.querySelectorAll('.mode-btn[data-mode]').forEach(btn => {
  btn.addEventListener('click', () => world.setMode(btn.dataset.mode))
})
document.getElementById('btn-summon-photo').addEventListener('click', () => {
  const name = world.summonNextPhoto(0)
  if (!name) showToast('相册里还没有照片，可在右侧「回忆相册」上传')
})
document.getElementById('btn-music').addEventListener('click', () => music.toggle())

function setZen(flag) {
  zenMode = flag
  if (zenMode) closeDrawer()
  document.getElementById('hud').classList.toggle('zen', zenMode)
}
document.getElementById('btn-zen').addEventListener('click', () => setZen(true))
document.getElementById('btn-zen-restore').addEventListener('click', () => setZen(false))

// Keyboard shortcuts
window.addEventListener('keydown', e => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
  if (e.key === '1') world.setMode('tree')
  else if (e.key === '2') world.setMode('burst')
  else if (e.key === '3') world.setMode('heart')
  else if (e.key === ' ') {
    e.preventDefault()
    music.toggle()
  } else if (e.key.toLowerCase() === 'p') {
    world.summonNextPhoto(0)
  } else if (e.key.toLowerCase() === 'h') {
    setZen(!zenMode)
  } else if (e.key === 'Escape') {
    if (zenMode) setZen(false)
    else if (activeDrawer) closeDrawer()
    else world.clearPhotoFocus()
  }
})

// Init
renderHero()
syncGalleryPhotos()
updateCountdown()
setInterval(updateCountdown, 1000)

const initialMode = new URLSearchParams(location.search).get('mode')
if (initialMode === 'burst' || initialMode === 'heart' || initialMode === 'tree') {
  world.setMode(initialMode)
}

loadUserPhotos().then(items => {
  if (items.length) {
    userPhotos = items
    syncGalleryPhotos()
  }
})
