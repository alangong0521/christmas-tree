export const AURORA_THEMES = {
  emerald: {
    id: 'emerald',
    label: '极光翠绿',
    swatch: 'linear-gradient(135deg, #13e69d, #61189e)',
    low: [0.014, 0.48, 0.34],
    high: [0.09, 0.94, 0.64],
    accent: [0.40, 0.11, 0.66],
    skyBottom: [0.045, 0.135, 0.191],
    skyTop: [0.012, 0.028, 0.068],
  },
  violet: {
    id: 'violet',
    label: '星夜紫罗兰',
    swatch: 'linear-gradient(135deg, #b85cff, #38b6ff)',
    low: [0.24, 0.16, 0.68],
    high: [0.76, 0.38, 0.98],
    accent: [0.16, 0.72, 0.96],
    skyBottom: [0.075, 0.095, 0.22],
    skyTop: [0.022, 0.018, 0.078],
  },
  crimson: {
    id: 'crimson',
    label: '暖冬金红',
    swatch: 'linear-gradient(135deg, #ff7b54, #ffd166)',
    low: [0.55, 0.14, 0.24],
    high: [0.98, 0.62, 0.34],
    accent: [0.96, 0.82, 0.42],
    skyBottom: [0.14, 0.085, 0.135],
    skyTop: [0.036, 0.018, 0.046],
  },
  glacier: {
    id: 'glacier',
    label: '冰川幻蓝',
    swatch: 'linear-gradient(135deg, #38e8ff, #2264f2)',
    low: [0.04, 0.36, 0.68],
    high: [0.24, 0.88, 1.0],
    accent: [0.64, 0.86, 1.0],
    skyBottom: [0.032, 0.12, 0.22],
    skyTop: [0.008, 0.026, 0.078],
  },
}

export const DEFAULT_CONFIG = {
  title: 'Merry Christmas',
  recipient: '',
  message: '愿今夜的极光与星辰，都落在你身旁。',
  auroraTheme: 'emerald',
  auroraIntensity: 1.0,
  meteors: true,
  snowDensity: 1.0,
  particles: 4600,
  primary: '#f6c873',
  accent: '#5ce3c0',
  bellColor: '#f3be61',
  box1: '#b82e3f',
  box2: '#2d7a5e',
  bells: 130,
  boxes: 52,
  showDefaultArt: true,
  musicTrack: 'silent-night',
}

export const STYLE_PRESETS = [
  {
    name: '经典极光',
    auroraTheme: 'emerald',
    primary: '#f6c873',
    accent: '#5ce3c0',
    bellColor: '#f3be61',
    box1: '#b82e3f',
    box2: '#2d7a5e',
  },
  {
    name: '星夜玫瑰',
    auroraTheme: 'violet',
    primary: '#f8b4d9',
    accent: '#9bd8ff',
    bellColor: '#f3a6c8',
    box1: '#9c2d62',
    box2: '#3f5291',
  },
  {
    name: '壁炉暖冬',
    auroraTheme: 'crimson',
    primary: '#ffd580',
    accent: '#ff8a65',
    bellColor: '#f5b841',
    box1: '#a82332',
    box2: '#8a5a2b',
  },
  {
    name: '冰雪奇缘',
    auroraTheme: 'glacier',
    primary: '#d8f4ff',
    accent: '#7ce7ff',
    bellColor: '#c7e8ff',
    box1: '#2a5f9e',
    box2: '#5587a8',
  },
]

const STORAGE_KEY = 'aurora_wish_tree_config_v1'

export function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_CONFIG }
    const parsed = JSON.parse(raw)
    return { ...DEFAULT_CONFIG, ...parsed }
  } catch {
    return { ...DEFAULT_CONFIG }
  }
}

export function saveConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
  } catch {
    // ignore private mode quota errors
  }
}
