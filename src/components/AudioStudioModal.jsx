import { useState, useEffect } from 'react'
import {
  X,
  Sliders,
  Sparkles,
  RotateCcw,
  Clock,
  Zap,
  Check,
  Moon,
  History,
  Play,
  Trash2,
} from 'lucide-react'
import { usePlayerStore } from '../store/usePlayerStore'
import { haptics } from '../utils/haptics'

export const EQ_BAND_LABELS = ['32Hz', '64Hz', '125Hz', '250Hz', '500Hz', '1kHz', '2kHz', '4kHz', '8kHz', '16kHz']

export const EQ_PRESETS = [
  { id: 'flat', name: 'Studio Reference (Flat)', icon: '🎚️', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass', name: 'Bass Blast & Club Sub', icon: '💥', bands: [8, 7, 5, 2, 0, 0, 0, 0, 1, 2] },
  { id: 'vocal', name: 'Vocal Clarity & Lyrics', icon: '🎤', bands: [-2, -1, 0, 1, 3, 5, 5, 4, 2, 1] },
  { id: 'edm', name: 'EDM Festival V-Curve', icon: '⚡', bands: [7, 6, 4, 1, -1, -2, 2, 5, 6, 7] },
  { id: 'acoustic', name: 'Acoustic Warmth', icon: '🎸', bands: [3, 4, 5, 4, 2, 1, 1, 2, 3, 3] },
  { id: 'spatial', name: 'Spatial 3D Sound Stage', icon: '🎧', bands: [4, 3, 2, 1, 0, 1, 3, 5, 6, 7] },
  { id: 'mellow', name: 'Late Night Mellow', icon: '🌙', bands: [2, 2, 1, 0, 0, -1, -2, -3, -5, -7] },
]

export const SPEED_PRESETS = [
  { label: '0.85x 🌙 Slowed + Reverb', speed: 0.85, tag: 'ATMOSPHERIC' },
  { label: '1.0x Normal', speed: 1.0, tag: 'STUDIO MASTER' },
  { label: '1.15x Upbeat', speed: 1.15, tag: 'FAST TEMPO' },
  { label: '1.25x ⚡ Nightcore', speed: 1.25, tag: 'HIGH ENERGY' },
]

export const SLEEP_OPTIONS = [
  { label: 'Off', val: null },
  { label: '15 Min', val: 15 },
  { label: '30 Min', val: 30 },
  { label: '45 Min', val: 45 },
  { label: '60 Min', val: 60 },
  { label: 'End of Track', val: 'endOfTrack' },
]

export default function AudioStudioModal() {
  const isStudioOpen = usePlayerStore((s) => s.isStudioOpen)
  const setIsStudioOpen = usePlayerStore((s) => s.setIsStudioOpen)
  const playbackSpeed = usePlayerStore((s) => s.playbackSpeed)
  const setPlaybackSpeed = usePlayerStore((s) => s.setPlaybackSpeed)
  const eqBands = usePlayerStore((s) => s.eqBands)
  const eqPreset = usePlayerStore((s) => s.eqPreset)
  const setEqBand = usePlayerStore((s) => s.setEqBand)
  const setEqPreset = usePlayerStore((s) => s.setEqPreset)
  const resetEq = usePlayerStore((s) => s.resetEq)
  const sleepTimerMinutes = usePlayerStore((s) => s.sleepTimerMinutes)
  const sleepTimerEndsAt = usePlayerStore((s) => s.sleepTimerEndsAt)
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer)
  const clearSleepTimer = usePlayerStore((s) => s.clearSleepTimer)
  const crossfadeSeconds = usePlayerStore((s) => s.crossfadeSeconds)
  const setCrossfadeSeconds = usePlayerStore((s) => s.setCrossfadeSeconds)
  const historyIds = usePlayerStore((s) => s.historyIds)
  const totalPlays = usePlayerStore((s) => s.totalPlays)
  const tracksById = usePlayerStore((s) => s.tracksById)
  const likedSet = usePlayerStore((s) => s.likedSet)
  const play = usePlayerStore((s) => s.play)
  const clearHistory = usePlayerStore((s) => s.clearHistory)

  const [activeTab, setActiveTab] = useState('eq') // 'eq' | 'speed' | 'sleep' | 'mix'
  const [remainingSecs, setRemainingSecs] = useState(0)

  // Live countdown ticker for sleep timer
  useEffect(() => {
    if (!sleepTimerEndsAt) {
      setRemainingSecs(0)
      return
    }
    const updateCountdown = () => {
      const diff = Math.max(0, Math.floor((sleepTimerEndsAt - Date.now()) / 1000))
      setRemainingSecs(diff)
    }
    updateCountdown()
    const timer = setInterval(updateCountdown, 1000)
    return () => clearInterval(timer)
  }, [sleepTimerEndsAt])

  // Close on Escape key
  useEffect(() => {
    if (!isStudioOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsStudioOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isStudioOpen, setIsStudioOpen])

  if (!isStudioOpen) return null

  // Format SVG curve points
  const svgCurvePath = (() => {
    const w = 480
    const h = 100
    const padding = 20
    const usableW = w - padding * 2
    const step = usableW / (eqBands.length - 1)

    const points = eqBands.map((db, i) => {
      const x = padding + i * step
      // -12dB maps to h - 10, +12dB maps to 10, 0dB maps to h / 2
      const y = h / 2 - (db / 12) * (h / 2 - 12)
      return { x, y }
    })

    let d = `M ${points[0].x} ${points[0].y}`
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i]
      const p1 = points[i + 1]
      const cp1x = p0.x + (p1.x - p0.x) / 2
      const cp1y = p0.y
      const cp2x = p0.x + (p1.x - p0.x) / 2
      const cp2y = p1.y
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x} ${p1.y}`
    }
    return { linePath: d, fillPath: `${d} L ${w - padding} ${h} L ${padding} ${h} Z`, points }
  })()

  const formatTimerDisplay = (sec) => {
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }

  return (
    <div className="modal-backdrop" onClick={() => setIsStudioOpen(false)}>
      <div className="audio-studio-modal card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="studio-header">
          <div className="studio-header-left">
            <div className="studio-icon-badge">
              <Sliders size={20} className="text-cyan" />
            </div>
            <div>
              <h2 className="studio-title">Audio Studio & Equalizer</h2>
              <p className="studio-subtitle">Parametric 10-Band EQ • Speed & Pitch FX • Sleep Timer</p>
            </div>
          </div>
          <button
            className="modal-close-btn"
            onClick={() => setIsStudioOpen(false)}
            aria-label="Close studio"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="studio-tabs-row">
          <button
            className={`studio-tab-btn ${activeTab === 'eq' ? 'active' : ''}`}
            onClick={() => {
              haptics.impact()
              setActiveTab('eq')
            }}
          >
            <Sliders size={15} />
            <span>10-Band Master EQ</span>
          </button>
          <button
            className={`studio-tab-btn ${activeTab === 'speed' ? 'active' : ''}`}
            onClick={() => {
              haptics.impact()
              setActiveTab('speed')
            }}
          >
            <Zap size={15} />
            <span>Speed & Pitch Deck</span>
            {playbackSpeed !== 1.0 && <span className="tab-active-dot" />}
          </button>
          <button
            className={`studio-tab-btn ${activeTab === 'sleep' ? 'active' : ''}`}
            onClick={() => {
              haptics.impact()
              setActiveTab('sleep')
            }}
          >
            <Moon size={15} />
            <span>Sleep Timer</span>
            {sleepTimerMinutes && <span className="tab-active-dot" />}
          </button>
          <button
            className={`studio-tab-btn ${activeTab === 'mix' ? 'active' : ''}`}
            onClick={() => {
              haptics.impact()
              setActiveTab('mix')
            }}
          >
            <History size={15} />
            <span>Mix & History</span>
            {crossfadeSeconds > 0 && <span className="tab-active-dot" />}
          </button>
        </div>

        {/* TAB 1: MASTER EQUALIZER */}
        {activeTab === 'eq' && (
          <div className="studio-tab-content">
            {/* Real-time Frequency Response Curve */}
            <div className="eq-curve-container">
              <div className="eq-curve-legend">
                <span>+12 dB</span>
                <span>0 dB (Reference)</span>
                <span>-12 dB</span>
              </div>
              <svg className="eq-curve-svg" viewBox="0 0 480 100" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="eqGlowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00f2fe" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#4facfe" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <line x1="20" y1="50" x2="460" y2="50" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" />
                <path d={svgCurvePath.fillPath} fill="url(#eqGlowGrad)" />
                <path d={svgCurvePath.linePath} fill="none" stroke="#00f2fe" strokeWidth="2.5" />
                {svgCurvePath.points.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={eqBands[i] !== 0 ? 4.5 : 3}
                    fill={eqBands[i] !== 0 ? '#00f2fe' : '#ffffff'}
                    stroke="#000"
                    strokeWidth="1.5"
                  />
                ))}
              </svg>
            </div>

            {/* Presets Strip */}
            <div className="eq-presets-row">
              {EQ_PRESETS.map((p) => (
                <button
                  key={p.id}
                  className={`eq-preset-pill ${eqPreset === p.id ? 'active' : ''}`}
                  onClick={() => {
                    haptics.impact()
                    setEqPreset(p.id, p.bands)
                  }}
                >
                  <span>{p.icon}</span>
                  <span>{p.name}</span>
                </button>
              ))}
              <button
                className="eq-reset-btn"
                onClick={() => {
                  haptics.impact()
                  resetEq()
                }}
                title="Reset to 0dB Reference"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            </div>

            {/* 10 Vertical Faders Grid */}
            <div className="eq-faders-grid">
              {EQ_BAND_LABELS.map((label, i) => {
                const val = eqBands[i]
                return (
                  <div key={label} className="eq-fader-col">
                    <span className={`eq-db-val ${val > 0 ? 'pos' : val < 0 ? 'neg' : ''}`}>
                      {val > 0 ? `+${val}` : val}
                    </span>
                    <div className="eq-slider-track-wrap">
                      <input
                        type="range"
                        min="-12"
                        max="12"
                        step="0.5"
                        value={val}
                        onChange={(e) => {
                          setEqBand(i, parseFloat(e.target.value))
                        }}
                        className="eq-vertical-slider"
                        aria-label={`${label} Gain`}
                      />
                    </div>
                    <span className="eq-freq-label">{label}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* TAB 2: SPEED & PITCH DECK */}
        {activeTab === 'speed' && (
          <div className="studio-tab-content speed-tab-content">
            <div className="speed-hero-card">
              <div className="speed-val-display">
                <span className="speed-number">{playbackSpeed.toFixed(2)}x</span>
                <span className="speed-status-pill">
                  {playbackSpeed === 0.85
                    ? 'SLOWED + REVERB ACTIVE'
                    : playbackSpeed === 1.25
                    ? 'NIGHTCORE BOOST ACTIVE'
                    : playbackSpeed === 1.0
                    ? '100% STUDIO NORMAL'
                    : 'CUSTOM SPEED'}
                </span>
              </div>

              {/* Quick Presets */}
              <div className="speed-presets-grid">
                {SPEED_PRESETS.map((item) => (
                  <button
                    key={item.speed}
                    className={`speed-preset-btn ${playbackSpeed === item.speed ? 'active' : ''}`}
                    onClick={() => {
                      haptics.impact()
                      setPlaybackSpeed(item.speed)
                    }}
                  >
                    <span className="speed-preset-label">{item.label}</span>
                    <span className="speed-preset-tag">{item.tag}</span>
                  </button>
                ))}
              </div>

              {/* Slider */}
              <div className="speed-slider-wrap">
                <div className="speed-slider-limits">
                  <span>0.5x (Half-Speed)</span>
                  <span>1.0x (Normal)</span>
                  <span>2.0x (Double-Speed)</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.05"
                  value={playbackSpeed}
                  onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                  className="speed-horizontal-range"
                />
              </div>

              <div className="speed-info-banner">
                <Sparkles size={16} className="text-cyan" />
                <p>
                  <strong>Slowed + Reverb</strong> drops playback to 0.85x for relaxing late-night listening.
                  <strong> Nightcore</strong> elevates tempo to 1.25x for workout and dance energy.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SMART SLEEP TIMER */}
        {activeTab === 'sleep' && (
          <div className="studio-tab-content sleep-tab-content">
            <div className="sleep-hero-card">
              {sleepTimerMinutes ? (
                <div className="sleep-active-banner">
                  <div className="sleep-countdown-wrap">
                    <Clock size={28} className="text-cyan animate-pulse" />
                    <div>
                      <span className="sleep-countdown-time">
                        {sleepTimerMinutes === 'endOfTrack'
                          ? 'Stopping at end of track'
                          : formatTimerDisplay(remainingSecs)}
                      </span>
                      <span className="sleep-countdown-sub">
                        {sleepTimerMinutes === 'endOfTrack'
                          ? 'Playback will pause when this track concludes'
                          : 'Music will smoothly fade out 20s before pausing'}
                      </span>
                    </div>
                  </div>
                  <button
                    className="sleep-cancel-btn"
                    onClick={() => {
                      haptics.impact()
                      clearSleepTimer()
                    }}
                  >
                    Cancel Timer
                  </button>
                </div>
              ) : (
                <p className="sleep-intro-text">
                  Fall asleep to music. Wavelength will automatically fade out the volume and pause playback when time expires.
                </p>
              )}

              <div className="sleep-options-grid">
                {SLEEP_OPTIONS.map((opt) => {
                  const isSelected = sleepTimerMinutes === opt.val
                  return (
                    <button
                      key={opt.label}
                      className={`sleep-option-card ${isSelected ? 'active' : ''}`}
                      onClick={() => {
                        haptics.impact()
                        setSleepTimer(opt.val)
                      }}
                    >
                      <div className="sleep-opt-icon">
                        {isSelected ? <Check size={18} className="text-cyan" /> : <Clock size={18} />}
                      </div>
                      <span className="sleep-opt-title">{opt.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: SMART CROSSFADE & PLAY HISTORY */}
        {activeTab === 'mix' && (
          <div className="studio-tab-content">
            <div className="sleep-hero-card">
              <div className="speed-val-display">
                <span className="speed-number">{crossfadeSeconds}s</span>
                <span className="speed-status-pill">
                  {crossfadeSeconds > 0 ? 'SMOOTH CROSSFADE ON' : 'GAPLESS DIRECT'}
                </span>
              </div>

              <div className="eq-presets-row" style={{ marginBottom: 4 }}>
                {[0, 3, 5, 8].map((sec) => (
                  <button
                    key={sec}
                    className={`eq-preset-pill ${crossfadeSeconds === sec ? 'active' : ''}`}
                    onClick={() => {
                      haptics.impact()
                      setCrossfadeSeconds(sec)
                    }}
                  >
                    {sec === 0 ? 'Off (0s)' : `${sec}s Smooth`}
                  </button>
                ))}
              </div>

              <div className="lib-db-status-left">
                <span className="lib-db-metric">
                  <strong>{totalPlays}</strong> Total Plays
                </span>
                <span className="lib-db-metric">
                  <strong>{historyIds.length}</strong> Recent Tracks
                </span>
                <span className="lib-db-metric">
                  <strong>{likedSet.size}</strong> Favorites
                </span>
              </div>

              <div className="studio-history-header">
                <strong>Recently Played</strong>
                {historyIds.length > 0 && (
                  <button
                    className="eq-reset-btn"
                    onClick={() => {
                      haptics.impact()
                      clearHistory()
                    }}
                  >
                    <Trash2 size={12} />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              <div className="studio-history-list">
                {historyIds.length === 0 ? (
                  <p className="sleep-intro-text">
                    Play any song to start building your listening history.
                  </p>
                ) : (
                  historyIds.slice(0, 8).map((id) => {
                    const t = tracksById.get(id)
                    if (!t) return null
                    return (
                      <button
                        key={id}
                        className="studio-history-row"
                        onClick={() => {
                          haptics.impact()
                          play(t.id)
                        }}
                      >
                        <div className="studio-history-meta">
                          <span className="studio-history-title">{t.title}</span>
                          <span className="studio-history-artist">{t.artist}</span>
                        </div>
                        <Play size={14} className="text-cyan" />
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
