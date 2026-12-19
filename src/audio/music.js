// Web Audio Music Box Synthesizer (Silent Night + Jingle Bells) & Local Audio Upload
// Both share a real AnalyserNode so lights and particles genuinely pulse to the music.

const NOTE_FREQ = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5,
}

// [melodyNote, bassNote, beats]
const TRACKS = {
  'silent-night': {
    label: '平安夜 · 八音盒',
    bpm: 84,
    notes: [
      ['G4', 'C3', 1.5], ['A4', null, 0.5], ['G4', 'G3', 1], ['E4', 'C4', 3],
      ['G4', 'C3', 1.5], ['A4', null, 0.5], ['G4', 'G3', 1], ['E4', 'C4', 3],
      ['D5', 'G3', 2], ['D5', 'B3', 1], ['B4', 'G3', 3],
      ['C5', 'C3', 2], ['C5', 'G3', 1], ['G4', 'E3', 3],
      ['A4', 'F3', 2], ['A4', 'C4', 1], ['C5', 'F3', 1.5], ['B4', null, 0.5], ['A4', 'C4', 1],
      ['G4', 'C3', 1.5], ['A4', null, 0.5], ['G4', 'G3', 1], ['E4', 'C4', 3],
      ['A4', 'F3', 2], ['A4', 'C4', 1], ['C5', 'F3', 1.5], ['B4', null, 0.5], ['A4', 'C4', 1],
      ['G4', 'C3', 1.5], ['A4', null, 0.5], ['G4', 'G3', 1], ['E4', 'C4', 3],
      ['D5', 'G3', 2], ['D5', 'B3', 1], ['F5', 'G3', 1.5], ['D5', null, 0.5], ['B4', 'G3', 1],
      ['C5', 'C3', 3], ['E5', 'G3', 3],
      ['C5', 'C3', 1.5], ['G4', null, 0.5], ['E4', 'G3', 1],
      ['G4', 'G3', 1.5], ['F4', null, 0.5], ['D4', 'B3', 1], ['C4', 'C3', 4],
    ],
  },
  'jingle-bells': {
    label: '铃儿响叮当 · 八音盒',
    bpm: 132,
    notes: [
      ['E5', 'C4', 1], ['E5', null, 1], ['E5', 'G3', 2],
      ['E5', 'C4', 1], ['E5', null, 1], ['E5', 'G3', 2],
      ['E5', 'C4', 1], ['G5', null, 1], ['C5', 'E3', 1.5], ['D5', null, 0.5], ['E5', 'C4', 4],
      ['F5', 'F3', 1], ['F5', null, 1], ['F5', 'C4', 1.5], ['F5', null, 0.5],
      ['F5', 'C4', 1], ['E5', null, 1], ['E5', 'G3', 1], ['E5', null, 0.5], ['E5', null, 0.5],
      ['E5', 'D3', 1], ['D5', null, 1], ['D5', 'G3', 1], ['E5', null, 1], ['D5', 'G3', 2], ['G5', 'B3', 2],
      ['E5', 'C4', 1], ['E5', null, 1], ['E5', 'G3', 2],
      ['E5', 'C4', 1], ['E5', null, 1], ['E5', 'G3', 2],
      ['E5', 'C4', 1], ['G5', null, 1], ['C5', 'E3', 1.5], ['D5', null, 0.5], ['E5', 'C4', 4],
      ['F5', 'F3', 1], ['F5', null, 1], ['F5', 'C4', 1.5], ['F5', null, 0.5],
      ['F5', 'C4', 1], ['E5', null, 1], ['E5', 'G3', 1], ['E5', null, 0.5], ['E5', null, 0.5],
      ['G5', 'G3', 1], ['G5', null, 1], ['F5', 'B3', 1], ['D5', null, 1], ['C5', 'C3', 4],
    ],
  },
}

export class MusicEngine {
  constructor({ track = 'silent-night', onStateChange }) {
    this.track = TRACKS[track] ? track : 'silent-night'
    this.onStateChange = onStateChange
    this.mode = 'synth' // 'synth' | 'file'
    this.playing = false
    this.title = TRACKS[this.track].label
    this.ctx = null
    this.master = null
    this.analyser = null
    this.freqData = null
    this.timer = null
    this.noteIndex = 0
    this.nextTime = 0
    this.audioEl = null
    this.mediaSource = null
    this.fileUrl = null
    this.pulseEnergy = 0
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.42
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 256
      this.analyser.smoothingTimeConstant = 0.78
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount)

      // Gentle stereo echo for dreamy music-box atmosphere
      const delay = this.ctx.createDelay(0.6)
      delay.delayTime.value = 0.28
      const fb = this.ctx.createGain()
      fb.gain.value = 0.28
      const wet = this.ctx.createGain()
      wet.gain.value = 0.26
      const filter = this.ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 2800

      this.master.connect(this.analyser)
      this.master.connect(delay)
      delay.connect(filter)
      filter.connect(fb)
      fb.connect(delay)
      filter.connect(wet)
      wet.connect(this.analyser)
      this.analyser.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
  }

  playBell(freq, startTime, duration, volume = 0.24) {
    if (!freq || !this.ctx) return
    const osc = this.ctx.createOscillator()
    const overtone = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    const overGain = this.ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, startTime)
    overtone.type = 'triangle'
    overtone.frequency.setValueAtTime(freq * 2, startTime)

    gain.gain.setValueAtTime(0.0001, startTime)
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + Math.max(0.45, duration * 1.35))

    overGain.gain.setValueAtTime(0.0001, startTime)
    overGain.gain.exponentialRampToValueAtTime(volume * 0.28, startTime + 0.008)
    overGain.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.28)

    osc.connect(gain)
    overtone.connect(overGain)
    overGain.connect(gain)
    gain.connect(this.master)

    osc.start(startTime)
    overtone.start(startTime)
    osc.stop(startTime + Math.max(0.55, duration * 1.45))
    overtone.stop(startTime + 0.35)
  }

  scheduleSynth() {
    if (!this.playing || this.mode !== 'synth' || !this.ctx) return
    const score = TRACKS[this.track] || TRACKS['silent-night']
    const secPerBeat = 60 / score.bpm
    const lookahead = 0.22

    while (this.nextTime < this.ctx.currentTime + lookahead) {
      const [melody, bass, beats] = score.notes[this.noteIndex]
      const dur = beats * secPerBeat
      if (melody && NOTE_FREQ[melody]) {
        this.playBell(NOTE_FREQ[melody], this.nextTime, dur, 0.26)
        this.pulseEnergy = Math.min(1, this.pulseEnergy + 0.45)
      }
      if (bass && NOTE_FREQ[bass]) {
        this.playBell(NOTE_FREQ[bass], this.nextTime, dur * 1.3, 0.14)
      }
      this.nextTime += dur
      this.noteIndex = (this.noteIndex + 1) % score.notes.length
    }
  }

  async play() {
    this.ensureContext()
    this.playing = true
    if (this.mode === 'file' && this.audioEl) {
      try {
        await this.audioEl.play()
      } catch {
        this.playing = false
      }
    } else {
      this.mode = 'synth'
      this.nextTime = this.ctx.currentTime + 0.06
      clearInterval(this.timer)
      this.timer = setInterval(() => this.scheduleSynth(), 60)
      this.scheduleSynth()
    }
    this.emit()
  }

  pause() {
    this.playing = false
    clearInterval(this.timer)
    this.timer = null
    this.audioEl?.pause()
    this.emit()
  }

  toggle() {
    if (this.playing) this.pause()
    else this.play()
  }

  setTrack(trackId) {
    if (!TRACKS[trackId]) return
    this.track = trackId
    this.mode = 'synth'
    this.title = TRACKS[trackId].label
    this.noteIndex = 0
    this.audioEl?.pause()
    if (this.playing) {
      this.nextTime = this.ctx ? this.ctx.currentTime + 0.05 : 0
      clearInterval(this.timer)
      this.timer = setInterval(() => this.scheduleSynth(), 60)
      this.scheduleSynth()
    }
    this.emit()
  }

  uploadFile(file) {
    if (!file) return
    this.ensureContext()
    clearInterval(this.timer)
    this.timer = null
    if (!this.audioEl) {
      this.audioEl = new Audio()
      this.audioEl.loop = true
      this.audioEl.crossOrigin = 'anonymous'
      this.mediaSource = this.ctx.createMediaElementSource(this.audioEl)
      this.mediaSource.connect(this.master)
    }
    if (this.fileUrl) URL.revokeObjectURL(this.fileUrl)
    this.fileUrl = URL.createObjectURL(file)
    this.audioEl.src = this.fileUrl
    this.mode = 'file'
    this.title = file.name.replace(/\.[^.]+$/, '')
    this.play()
  }

  getLevel() {
    if (!this.playing || !this.analyser || !this.freqData) {
      this.pulseEnergy *= 0.9
      return this.pulseEnergy
    }
    this.analyser.getByteFrequencyData(this.freqData)
    let sum = 0
    for (let i = 1; i < this.freqData.length; i++) sum += this.freqData[i]
    const spec = Math.min(1, sum / ((this.freqData.length - 1) * 58))
    this.pulseEnergy *= 0.92
    return Math.min(1, Math.max(spec, this.pulseEnergy * 0.65))
  }

  emit() {
    this.onStateChange?.({ playing: this.playing, title: this.title, track: this.track, mode: this.mode })
  }

  dispose() {
    this.pause()
    if (this.fileUrl) URL.revokeObjectURL(this.fileUrl)
    this.ctx?.close().catch(() => {})
  }
}

export const BUILTIN_TRACKS = Object.entries(TRACKS).map(([id, t]) => ({ id, label: t.label }))
