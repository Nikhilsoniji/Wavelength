import { useEffect, useState } from 'react'
import {
  X,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  Volume1,
  VolumeX,
  Heart,
  Mic2,
  Sliders,
  Sparkles,
} from 'lucide-react'
import { usePlayerStore, LISTENING_MODES } from '../store/usePlayerStore'
import { getTrackLyrics, getSynchronousLyrics } from '../data/lyrics'
import { getActiveLineIndex } from '../utils/lyricsParser'
import { haptics } from '../utils/haptics'
import Hero3DVisualizer from './Hero3DVisualizer'
import AudioSpectrumVisualizer from './AudioSpectrumVisualizer'
import AlbumArt from './AlbumArt'
import WaveformSeek from './WaveformSeek'

function fmt(s) {
  if (!s || !Number.isFinite(s)) return '0:00'
  const m = Math.floor(s / 60)
  const sc = Math.floor(s % 60)
  return `${m}:${String(sc).padStart(2, '0')}`
}

export default function ImmersiveMode() {
  const isImmersiveMode = usePlayerStore((s) => s.isImmersiveMode)
  const setIsImmersiveMode = usePlayerStore((s) => s.setIsImmersiveMode)
  const track = usePlayerStore((s) => s.currentTrack())
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const toggle = usePlayerStore((s) => s.toggle)
  const next = usePlayerStore((s) => s.next)
  const prev = usePlayerStore((s) => s.prev)
  const currentTime = usePlayerStore((s) => s.currentTime)
  const duration = usePlayerStore((s) => s.duration)
  const volume = usePlayerStore((s) => s.volume)
  const muted = usePlayerStore((s) => s.muted)
  const toggleMute = usePlayerStore((s) => s.toggleMute)
  const shuffle = usePlayerStore((s) => s.shuffle)
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle)
  const repeat = usePlayerStore((s) => s.repeat)
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat)
  const seekTo = usePlayerStore((s) => s.seekTo)
  const likedIds = usePlayerStore((s) => s.likedIds)
  const toggleLike = usePlayerStore((s) => s.toggleLike)
  const eqPreset = usePlayerStore((s) => s.eqPreset)
  const playbackSpeed = usePlayerStore((s) => s.playbackSpeed)
  const applyListeningMode = usePlayerStore((s) => s.applyListeningMode)
  const setIsStudioOpen = usePlayerStore((s) => s.setIsStudioOpen)
  const setIsLyricsOpen = usePlayerStore((s) => s.setIsLyricsOpen)
  const isStudioOpen = usePlayerStore((s) => s.isStudioOpen)
  const isLyricsOpen = usePlayerStore((s) => s.isLyricsOpen)

  const [lyrics, setLyrics] = useState([])

  useEffect(() => {
    if (!isImmersiveMode || !track) return
    let cancelled = false
    setLyrics(getSynchronousLyrics(track))
    getTrackLyrics(track)
      .then((lines) => {
        if (!cancelled && Array.isArray(lines) && lines.length > 0) {
          setLyrics(lines)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [isImmersiveMode, track?.id])

  useEffect(() => {
    if (!isImmersiveMode) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isStudioOpen && !isLyricsOpen) {
        setIsImmersiveMode(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isImmersiveMode, isStudioOpen, isLyricsOpen, setIsImmersiveMode])

  if (!isImmersiveMode || !track) return null

  const isLiked = likedIds.includes(track.id)
  const activeIdx = getActiveLineIndex(lyrics, currentTime)
  const activeLyric = activeIdx >= 0 ? lyrics[activeIdx]?.text : null
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  const hue = track.hue || 280

  return (
    <div
      className="immersive-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Immersive Music Mode"
    >
      {/* Dynamic Ambient Backdrop + WebGL 3D Visualizer */}
      <div
        className="immersive-ambient-bg"
        style={{
          background: `radial-gradient(circle at 50% 30%, hsl(${hue} 78% 28% / 0.55), transparent 65%),
                       radial-gradient(circle at 20% 80%, hsl(${(hue + 55) % 360} 70% 20% / 0.45), transparent 60%),
                       #06060a`,
        }}
      />
      <div className="immersive-3d-layer">
        <Hero3DVisualizer isPlaying={isPlaying} hue={hue} />
      </div>

      <div className="immersive-shell">
        {/* Top Bar */}
        <header className="immersive-header">
          <div className="immersive-badge">
            <Sparkles size={14} className="text-cyan" />
            <span>IMMERSIVE MODE</span>
            {track.isLive && <span className="immersive-live-tag">LIVE</span>}
          </div>

          {/* Listening Modes Quick Switcher */}
          <div className="immersive-modes-row" role="group" aria-label="Listening Modes">
            {LISTENING_MODES.map((m) => {
              const isActive = eqPreset === m.eqPreset && Math.abs(playbackSpeed - m.speed) < 0.01
              return (
                <button
                  key={m.id}
                  className={`exp-mode-pill ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    haptics.impact()
                    applyListeningMode(m.id)
                  }}
                >
                  <span>{m.icon}</span>
                  <span>{m.label}</span>
                </button>
              )
            })}
          </div>

          <div className="immersive-header-actions">
            <button
              className="immersive-icon-btn"
              onClick={() => setIsLyricsOpen(true)}
              title="Full Synced Lyrics"
              aria-label="Full Synced Lyrics"
            >
              <Mic2 size={18} />
            </button>
            <button
              className="immersive-icon-btn"
              onClick={() => setIsStudioOpen(true)}
              title="Audio Studio & 10-Band EQ"
              aria-label="Audio Studio & 10-Band EQ"
            >
              <Sliders size={18} />
            </button>
            <button
              className="immersive-icon-btn immersive-close-btn"
              onClick={() => setIsImmersiveMode(false)}
              title="Exit Immersive Mode (Esc)"
              aria-label="Exit Immersive Mode"
            >
              <X size={20} />
            </button>
          </div>
        </header>

        {/* Centerpiece */}
        <div className="immersive-center">
          <div className={`immersive-art-stage ${isPlaying ? 'playing' : ''}`}>
            <AlbumArt
              hue={hue}
              thumbnail={track.thumbnail || track.cover}
              size={240}
              rounded={28}
              spinning={isPlaying}
            />
          </div>

          <div className="immersive-track-meta">
            <div className="immersive-title-row">
              <h1 className="immersive-title">{track.title}</h1>
              <button
                className={`exp-like-btn ${isLiked ? 'liked' : ''}`}
                onClick={() => {
                  haptics.impact()
                  toggleLike(track.id)
                }}
                aria-label={isLiked ? 'Remove from Favorites' : 'Add to Favorites'}
              >
                <Heart
                  size={22}
                  fill={isLiked ? 'var(--accent)' : 'none'}
                  color={isLiked ? 'var(--accent)' : 'currentColor'}
                />
              </button>
            </div>
            <p className="immersive-artist">
              {track.artist}
              {track.album ? ` • ${track.album}` : ''}
            </p>
          </div>

          {/* Live Synced Lyric Pill */}
          {activeLyric && (
            <button
              className="immersive-lyric-pill"
              onClick={() => setIsLyricsOpen(true)}
              title="Open full synchronized lyrics"
            >
              <Mic2 size={14} className="text-cyan" />
              <span>{activeLyric}</span>
            </button>
          )}

          <div className="immersive-spectrum-box">
            <AudioSpectrumVisualizer
              isPlaying={isPlaying}
              currentTime={currentTime}
              isYouTube={track.isYouTube}
              hue={hue}
              height={72}
              barCount={48}
              showControls={true}
            />
          </div>
        </div>

        {/* Bottom Transport Dock */}
        <footer className="immersive-controls-dock">
          <div className="immersive-seek-row">
            <span className="exp-time-txt">{fmt(currentTime)}</span>
            <WaveformSeek
              currentTime={currentTime}
              duration={duration}
              onSeek={seekTo}
              hue={hue}
            />
            <span className="exp-time-txt">{fmt(duration)}</span>
          </div>

          <div className="immersive-transport-row">
            <button
              className={`exp-ctrl-btn ${shuffle ? 'active' : ''}`}
              onClick={toggleShuffle}
              aria-label="Shuffle"
            >
              <Shuffle size={20} />
            </button>
            <button className="exp-ctrl-btn exp-ctrl-skip" onClick={prev} aria-label="Previous">
              <SkipBack size={26} fill="currentColor" />
            </button>
            <button
              className="exp-play-btn"
              onClick={toggle}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause size={28} fill="#0a0a0a" />
              ) : (
                <Play size={28} fill="#0a0a0a" />
              )}
            </button>
            <button className="exp-ctrl-btn exp-ctrl-skip" onClick={next} aria-label="Next">
              <SkipForward size={26} fill="currentColor" />
            </button>
            <button
              className={`exp-ctrl-btn ${repeat !== 'off' ? 'active' : ''}`}
              onClick={cycleRepeat}
              aria-label="Repeat"
            >
              {repeat === 'one' ? <Repeat1 size={20} /> : <Repeat size={20} />}
            </button>
            <button className="exp-ctrl-btn" onClick={toggleMute} aria-label="Toggle Mute">
              <VolumeIcon size={20} />
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
