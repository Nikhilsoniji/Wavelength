import { useState, useEffect, useRef, useMemo } from 'react'
import { useAudioEngine } from './hooks/useAudioEngine'
import { usePlayerStore } from './store/usePlayerStore'
import Sidebar from './components/Sidebar'
import Library from './components/Library'
import Queue from './components/Queue'
import Radio from './components/Radio'
import AiDj from './components/AiDj'
import PlayerBar from './components/PlayerBar'
import OnboardingScreen from './components/OnboardingScreen'
import AuthScreen from './components/AuthScreen'
import LandingPage from './components/LandingPage'
import ImportYouTubeModal from './components/ImportYouTubeModal'
import { WavelengthLogo, SpotifyLogo } from './components/RealLogos'
import AboutUs from './components/AboutUs'
import VideoStreamPlayer from './components/VideoStreamPlayer'
import LyricsView from './components/LyricsView'
import Hero3DVisualizer from './components/Hero3DVisualizer'
import AlbumArt from './components/AlbumArt'
import YouTubeMusicBrowser from './components/YouTubeMusicBrowser'
import MusicLaunchpad from './components/MusicLaunchpad'
import SpotifyChannel from './components/SpotifyChannel'
import AudioStudioModal from './components/AudioStudioModal'
import ImmersiveMode from './components/ImmersiveMode'
import OpenWorldGame from './components/OpenWorldGame'
import {
  Sparkles,
  Search,
  Upload,
  Play,
  Pause,
  User,
  Disc3,
  Headphones,
  Youtube,
  Info,
  Wifi,
  WifiOff,
  X,
  Tv,
  Mic2,
  SkipForward,
  Rocket,
  Sliders,
  Gamepad2,
} from 'lucide-react'

const AI_CARDS = [
  {
    id: 'bollywood-vibes',
    tag: 'Bollywood Hits 2026',
    title: 'Desi Chartbusters',
    desc: 'The biggest romantic melodies, party anthems, and viral Bollywood hits curated for you.',
    color: '#f59e0b',
    bg: 'linear-gradient(135deg, rgba(50, 25, 5, 0.95) 0%, rgba(120, 53, 15, 0.85) 45%, rgba(20, 10, 5, 0.95) 100%)',
    trackId: 'bw-1',
  },
  {
    id: 'hollywood-hot100',
    tag: 'Global Pop & Billboard',
    title: 'Hollywood Hot 100',
    desc: 'Worldwide trending hits from Lady Gaga, Bruno Mars, Sabrina Carpenter, Billie Eilish & The Weeknd.',
    color: '#cabeff',
    bg: 'linear-gradient(135deg, rgba(26, 5, 51, 0.95) 0%, rgba(45, 10, 107, 0.85) 45%, rgba(10, 26, 61, 0.95) 100%)',
    trackId: 'hw-1',
  },
  {
    id: 'party-beats',
    tag: 'Club & Dance Fire',
    title: 'Party & Club Heat',
    desc: 'Electrifying club anthems featuring Tauba Tauba, Jhoome Jo Pathaan, Kala Chashma & Dilbar.',
    color: '#ec4899',
    bg: 'linear-gradient(135deg, rgba(50, 0, 30, 0.95) 0%, rgba(112, 26, 117, 0.85) 45%, rgba(20, 5, 25, 0.95) 100%)',
    trackId: 'bw-2',
  },
]

const QUICK_FILTERS = [
  { id: 'all', label: 'All Hits' },
  { id: 'recent', label: '🕒 Recent' },
  { id: 'world', label: '🎮 3D World' },
  { id: 'immerse', label: '✨ Immerse' },
  { id: 'favorites', label: '❤️ Favorites' },
  { id: 'spotify', label: '🟢 Spotify' },
  { id: 'launch', label: '🚀 Launchpad' },
  { id: 'studio', label: '🎛️ Studio EQ' },
  { id: 'ytmusic', label: '🔴 YouTube Music' },
  { id: 'video', label: '📺 Live Video' },
  { id: 'offline', label: '⚡ Offline Ready' },
  { id: 'bollywood', label: 'Bollywood' },
  { id: 'hollywood', label: 'Hollywood' },
  { id: 'radio', label: 'Live Radio' },
  { id: 'ambient', label: 'AI Mixes' },
]

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good Morning'
  if (h < 17) return 'Good Afternoon'
  return 'Good Evening'
}

export default function App() {
  const [flowStep, setFlowStep] = useState(() => {
    try {
      return localStorage.getItem('wavelength_flow_step') || 'main'
    } catch {
      return 'main'
    }
  })
  const [view, setView] = useState('library')
  const [searchQuery, setSearchQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState('all')
  const [isYouTubeModalOpen, setIsYouTubeModalOpen] = useState(false)

  const updateFlowStep = (step) => {
    setFlowStep(step)
    try {
      localStorage.setItem('wavelength_flow_step', step)
    } catch {}
  }

  const { seekTo } = useAudioEngine()
  const track = usePlayerStore((s) => s.currentTrack())
  const currentId = usePlayerStore((s) => s.currentId)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const toggle = usePlayerStore((s) => s.toggle)
  const play = usePlayerStore((s) => s.play)
  const loadSavedTracks = usePlayerStore((s) => s.loadSavedTracks)
  const loadSavedPlaylists = usePlayerStore((s) => s.loadSavedPlaylists)
  const loadRadioStations = usePlayerStore((s) => s.loadRadioStations)
  const addUploadedTrack = usePlayerStore((s) => s.addUploadedTrack)
  const library = usePlayerStore((s) => s.library)
  const savedPlaylists = usePlayerStore((s) => s.savedPlaylists)
  const isEffectiveOffline = usePlayerStore((s) => s.isEffectiveOffline())
  const isOfflineSimulated = usePlayerStore((s) => s.isOfflineSimulated)
  const toggleOfflineSimulation = usePlayerStore((s) => s.toggleOfflineSimulation)
  const offlineWarning = usePlayerStore((s) => s.offlineWarning)
  const dismissOfflineWarning = usePlayerStore((s) => s.dismissOfflineWarning)
  const next = usePlayerStore((s) => s.next)
  const setIsLyricsOpen = usePlayerStore((s) => s.setIsLyricsOpen)
  const isVideoMode = usePlayerStore((s) => s.isVideoMode)
  const toggleVideoMode = usePlayerStore((s) => s.toggleVideoMode)
  const currentUser = usePlayerStore((s) => s.currentUser)
  const isStudioOpen = usePlayerStore((s) => s.isStudioOpen)
  const setIsStudioOpen = usePlayerStore((s) => s.setIsStudioOpen)
  const toggleStudio = usePlayerStore((s) => s.toggleStudio)
  const sleepTimerMinutes = usePlayerStore((s) => s.sleepTimerMinutes)
  const playbackSpeed = usePlayerStore((s) => s.playbackSpeed)
  const eqPreset = usePlayerStore((s) => s.eqPreset)
  const likedIds = usePlayerStore((s) => s.likedIds)
  const historyIds = usePlayerStore((s) => s.historyIds)
  const tracksById = usePlayerStore((s) => s.tracksById)
  const setIsImmersiveMode = usePlayerStore((s) => s.setIsImmersiveMode)

  const fileInputRef = useRef(null)

  useEffect(() => {
    loadSavedTracks()
    loadSavedPlaylists()
    loadRadioStations()
  }, [loadSavedTracks, loadSavedPlaylists, loadRadioStations])

  // Global desktop playback keyboard shortcuts (Space, M, I, Shift+ArrowLeft/Right)
  useEffect(() => {
    if (flowStep !== 'main' || view === 'world') return
    const handleKeyDown = (e) => {
      const target = e.target
      const tag = target?.tagName
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return
      }
      if (e.code === 'Space' && tag !== 'BUTTON' && tag !== 'A') {
        e.preventDefault()
        usePlayerStore.getState().toggle()
      } else if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        usePlayerStore.getState().toggleMute()
      } else if ((e.key === 'i' || e.key === 'I') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        usePlayerStore.getState().toggleImmersiveMode()
      } else if (e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault()
        usePlayerStore.getState().next()
      } else if (e.shiftKey && e.key === 'ArrowLeft') {
        e.preventDefault()
        usePlayerStore.getState().prev()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [flowStep, view])

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      addUploadedTrack(file)
      e.target.value = ''
    }
  }

  const recentTracks = useMemo(() => {
    if (activeFilter === 'recent') {
      const recents = []
      for (let i = 0; i < historyIds.length && recents.length < 20; i++) {
        const t = tracksById.get(historyIds[i])
        if (t) recents.push(t)
      }
      return recents
    }
    if (activeFilter === 'favorites') {
      const favs = []
      for (let i = 0; i < likedIds.length && favs.length < 20; i++) {
        const t = tracksById.get(likedIds[i])
        if (t) favs.push(t)
      }
      return favs
    }
    const takeFirst = (pred) => {
      const out = []
      for (let i = 0; i < library.length && out.length < 10; i++) {
        if (pred(library[i])) out.push(library[i])
      }
      return out
    }
    if (activeFilter === 'video') return takeFirst((t) => t.isVideoStream)
    if (activeFilter === 'offline') return takeFirst((t) => t.isOfflineReady || t.isUploaded || t.src || t.blob)
    if (activeFilter === 'bollywood') return takeFirst((t) => t.category === 'Bollywood')
    if (activeFilter === 'hollywood') return takeFirst((t) => t.category === 'Hollywood')
    return library.slice(0, 10)
  }, [library, activeFilter, likedIds, historyIds, tracksById])

  // Flow Routing (kept below all hooks to satisfy Rules of Hooks)
  if (flowStep === 'landing') {
    return <LandingPage onBack={() => updateFlowStep('main')} />
  }
  if (flowStep === 'onboarding') {
    return (
      <OnboardingScreen
        onComplete={() => updateFlowStep('auth')}
        onDownload={() => updateFlowStep('landing')}
      />
    )
  }
  if (flowStep === 'auth') {
    return <AuthScreen onComplete={() => updateFlowStep('main')} />
  }

  return (
    <div className="stitch-shell">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept="audio/*"
        style={{ display: 'none' }}
      />

      {/* Top Navigation */}
      <header className="stitch-topbar">
        <div className="stitch-topbar-brand" onClick={() => setView('library')} role="button" tabIndex={0}>
          <WavelengthLogo size={32} glowing={false} />
          <div className="brand-header-info">
            <span className="brand-header-name">Wavelength</span>
          </div>
        </div>

        <div className="stitch-topbar-center">
          <div className="topbar-search-wrap">
            <Search size={16} className="search-icon-dim" />
            <input
              type="text"
              placeholder="Search tracks, artists, radio..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="topbar-search-input"
            />
          </div>
        </div>

        <div className="stitch-topbar-actions">
          <button
            className={`stitch-topbar-btn ${isEffectiveOffline ? 'offline-active-btn' : ''}`}
            onClick={toggleOfflineSimulation}
            title={
              isEffectiveOffline
                ? 'Offline Mode Active — Click to switch Online'
                : 'Online Mode — Click to simulate / test Offline Mode'
            }
          >
            {isEffectiveOffline ? <WifiOff size={18} className="text-amber" /> : <Wifi size={18} />}
          </button>
          <button
            className={`stitch-topbar-btn ${view === 'world' ? 'active' : ''}`}
            onClick={() => setView('world')}
            title="Sonic Horizon 3D Open World Game"
          >
            <Gamepad2 size={18} />
          </button>
          <button
            className={`stitch-topbar-btn launch-topbar-btn ${view === 'launch' ? 'active' : ''}`}
            onClick={() => setView('launch')}
            title="Music Launchpad & Premieres"
          >
            <Rocket size={18} className="launch-icon-topbar" />
          </button>
          <button
            className={`stitch-topbar-btn spotify-topbar-btn ${view === 'spotify' ? 'active' : ''}`}
            onClick={() => setView('spotify')}
            title="Spotify Premium Master Channel"
          >
            <SpotifyLogo size={18} color={view === 'spotify' ? '#1ED760' : 'currentColor'} />
          </button>
          <button
            className={`stitch-topbar-btn yt-topbar-btn ${view === 'ytmusic' ? 'active' : ''}`}
            onClick={() => setView('ytmusic')}
            title="YouTube Music Web Browser & Cloner"
          >
            <Youtube size={18} className="yt-icon-topbar" />
          </button>
          <button
            className={`stitch-topbar-btn studio-topbar-btn ${isStudioOpen ? 'active' : ''}`}
            onClick={() => toggleStudio()}
            title="Audio Studio & Master Equalizer"
          >
            <Sliders size={18} className="studio-icon-topbar" />
            {(sleepTimerMinutes || playbackSpeed !== 1.0 || eqPreset !== 'flat') && (
              <span className="topbar-studio-dot" />
            )}
          </button>
          <button
            className="stitch-topbar-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Upload Audio"
          >
            <Upload size={18} />
          </button>
          <button
            className={`stitch-topbar-btn ${view === 'about' ? 'active' : ''}`}
            onClick={() => setView('about')}
            title="About Us"
          >
            <Info size={18} />
          </button>
          <button
            className={`stitch-topbar-btn user-avatar-btn ${currentUser ? 'has-user-badge' : ''}`}
            onClick={() => updateFlowStep('auth')}
            title={currentUser ? `Account: ${currentUser.name || currentUser.email}` : 'Sign In / Account'}
            aria-label="Account"
          >
            {currentUser ? (
              <span className="topbar-user-initial">
                {(currentUser.name || currentUser.email || 'U')[0].toUpperCase()}
              </span>
            ) : (
              <User size={18} />
            )}
          </button>
        </div>
      </header>

      {/* Offline Status Banner */}
      {isEffectiveOffline && (
        <div className="offline-status-banner">
          <div className="offline-banner-content">
            <div className="offline-badge-pill">
              <WifiOff size={13} />
              <span>Offline Mode</span>
            </div>
            <span className="offline-banner-text">
              {offlineWarning
                ? `"${offlineWarning.trackTitle}" requires internet. Playing "${offlineWarning.fallbackTitle}" offline.`
                : 'Operating from local device storage. Playing offline & uploaded tracks.'}
            </span>
          </div>
          <div className="offline-banner-actions">
            <button
              className="offline-banner-btn"
              onClick={() => {
                const offlineTrack = library.find(
                  (t) => t.isOfflineReady || t.isUploaded || t.src || t.blob
                )
                if (offlineTrack) play(offlineTrack.id)
              }}
            >
              Play Offline Track
            </button>
            {isOfflineSimulated && (
              <button
                className="offline-banner-btn offline-exit-btn"
                onClick={toggleOfflineSimulation}
              >
                Go Online
              </button>
            )}
            {offlineWarning && (
              <button
                className="offline-banner-close"
                onClick={dismissOfflineWarning}
                aria-label="Dismiss notice"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="stitch-main" key={view}>
        {view === 'library' && (
          <div className="stitch-home">
            {/* Greeting */}
            <div className="stitch-greeting">
              <h1 className="stitch-greeting-title">{getGreeting()}</h1>
              <p className="stitch-greeting-sub">
                Your personal music library, curated just for you.
              </p>
            </div>

            {/* Elevated Spatial Hero Banner with 3D Visualizer */}
            <section className="hero-spatial-banner">
              <Hero3DVisualizer isPlaying={isPlaying} hue={track?.hue || 280} />

              <div
                className="hero-banner-backdrop"
                style={{
                  background: `
                    radial-gradient(circle at 80% 25%, hsl(${track?.hue || 280} 85% 35% / 0.35), transparent 60%),
                    radial-gradient(circle at 20% 75%, hsl(${((track?.hue || 280) + 45) % 360} 75% 25% / 0.25), transparent 65%)
                  `,
                }}
              />

              <div className="hero-banner-grid">
                <div className="hero-banner-info">
                  <div className="hero-banner-top-badges">
                    <div className="hero-banner-tag">
                      <Sparkles size={13} className="hero-tag-icon" />
                      <span>{isPlaying ? 'NOW PLAYING' : 'AUDIO HORIZON'}</span>
                    </div>
                    <span className="hero-audio-format-pill">
                      24-BIT / 96kHz LOSSLESS
                    </span>
                    {track?.isOfflineReady && (
                      <span className="hero-offline-pill">OFFLINE READY</span>
                    )}
                  </div>

                  <h2 className="hero-banner-title">
                    {track ? track.title : 'Wavelength Horizon'}
                  </h2>
                  <p className="hero-banner-desc">
                    {track
                      ? `${track.artist} • ${track.album}`
                      : 'Pick a track from your library or explore curated mixes below.'}
                  </p>

                  <div className="hero-banner-actions">
                    <button
                      className="hero-play-main-btn"
                      onClick={() => (track ? toggle() : play(library[0]?.id || 'bw-1'))}
                    >
                      {isPlaying ? (
                        <>
                          <Pause size={18} fill="currentColor" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play size={18} fill="currentColor" />
                          <span>Play</span>
                        </>
                      )}
                    </button>

                    <button
                      className="hero-secondary-btn"
                      onClick={() => setIsLyricsOpen(true)}
                      title="Open Live Synchronized Lyrics"
                    >
                      <Mic2 size={16} />
                      <span>Lyrics</span>
                    </button>

                    {track?.isYouTube && (
                      <button
                        className={`hero-secondary-btn ${isVideoMode ? 'active' : ''}`}
                        onClick={() => toggleVideoMode('pip')}
                        title="Watch Video Stream"
                      >
                        <Tv size={16} />
                        <span>Video</span>
                      </button>
                    )}

                    <button
                      className="hero-icon-only-btn"
                      onClick={next}
                      title="Next Track"
                    >
                      <SkipForward size={18} />
                    </button>
                  </div>
                </div>

                {/* Right Vinyl & Sleeve Disc Display */}
                {track && (
                  <div className="hero-banner-art-wrap">
                    <div className={`hero-vinyl-sleeve ${isPlaying ? 'playing' : ''}`}>
                      <div
                        className="hero-vinyl-record"
                        style={{ '--record-hue': track.hue || 280 }}
                      >
                        <div className="hero-vinyl-grooves" />
                        <div className="hero-vinyl-center" />
                      </div>
                      <div className="hero-vinyl-cover">
                        <AlbumArt
                          hue={track.hue || 280}
                          thumbnail={track.thumbnail || track.cover}
                          size={130}
                          rounded={16}
                          spinning={false}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Quick Filter Pills */}
            <div className="quick-filters-row">
              {QUICK_FILTERS.map((f) => (
                <button
                  key={f.id}
                  className={`filter-pill-btn ${activeFilter === f.id ? 'active' : ''}`}
                  onClick={() => {
                    if (f.id === 'immerse') {
                      setIsImmersiveMode(true)
                      return
                    }
                    setActiveFilter(f.id)
                    if (f.id === 'world') setView('world')
                    if (f.id === 'studio') setIsStudioOpen(true)
                    if (f.id === 'spotify') setView('spotify')
                    if (f.id === 'radio') setView('radio')
                    if (f.id === 'ambient') setView('aidj')
                    if (f.id === 'ytmusic') setView('ytmusic')
                    if (f.id === 'launch') setView('launch')
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Made for You — AI Mixes */}
            <section className="stitch-section">
              <div className="stitch-section-header">
                <h2 className="stitch-section-title">
                  <Sparkles size={20} />
                  <span>Made for You</span>
                </h2>
                <button className="stitch-see-all" onClick={() => setView('aidj')}>
                  See All →
                </button>
              </div>

              <div className="stitch-cards-scroll">
                {AI_CARDS.map((card) => {
                  const isThisPlaying = isPlaying && currentId === card.trackId
                  return (
                    <div
                      key={card.id}
                      className="stitch-hero-card"
                      style={{ background: card.bg }}
                      onClick={() => (isThisPlaying ? toggle() : play(card.trackId))}
                    >
                      <div className="stitch-hero-card-body">
                        <div className="stitch-hero-tag">
                          <span className="stitch-pulse-dot" style={{ background: card.color }} />
                          <span style={{ color: card.color }}>{card.tag}</span>
                        </div>
                        <h3 className="stitch-hero-title">{card.title}</h3>
                        <p className="stitch-hero-desc">{card.desc}</p>
                        <div className="stitch-hero-footer">
                          <div className="stitch-avatar-stack">
                            {[0, 1, 2].map((i) => (
                              <div
                                key={i}
                                className="stitch-avatar"
                                style={{ background: `hsl(${200 + i * 40}, 75%, 50%)` }}
                              >
                                {String.fromCharCode(65 + i)}
                              </div>
                            ))}
                          </div>
                          <button className="stitch-hero-play" aria-label={`Play ${card.title}`}>
                            {isThisPlaying ? (
                              <Pause size={20} fill="#000" />
                            ) : (
                              <Play size={20} fill="#000" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* Saved Playlists */}
            {savedPlaylists.length > 0 && (
              <section className="stitch-section">
                <div className="stitch-section-header">
                  <h2 className="stitch-section-title">
                    <Youtube size={20} className="yt-icon-red" />
                    <span>Saved Playlists</span>
                  </h2>
                  <button className="stitch-see-all" onClick={() => setIsYouTubeModalOpen(true)}>
                    Manage ({savedPlaylists.length}) →
                  </button>
                </div>

                <div className="stitch-small-cards-scroll">
                  {savedPlaylists.map((pl) => {
                    const isThisPlaying = isPlaying && pl.tracks?.some((t) => t.id === currentId)
                    return (
                      <div
                        key={pl.id}
                        className={`stitch-small-card yt-playlist-card ${isThisPlaying ? 'is-playing-card' : ''}`}
                        onClick={() => playPlaylist(pl)}
                        title={`Play "${pl.title}" (${pl.trackCount || pl.tracks?.length} tracks)`}
                      >
                        <div
                          className="stitch-small-art"
                          style={{
                            background: pl.thumbnail
                              ? `url(${pl.thumbnail}) center/cover no-repeat`
                              : `linear-gradient(135deg, #ff0033 0%, #330011 100%)`,
                          }}
                        >
                          <div className="stitch-small-art-overlay">
                            <button className="stitch-small-play" aria-label={`Play ${pl.title}`}>
                              {isThisPlaying ? (
                                <Pause size={18} fill="#000" />
                              ) : (
                                <Play size={18} fill="#000" />
                              )}
                            </button>
                          </div>
                          <div className="yt-card-badge">
                            <Youtube size={10} className="yt-icon-red" />
                            <span>{pl.trackCount || pl.tracks?.length || 0}</span>
                          </div>
                          {isThisPlaying && (
                            <div className="card-live-eq">
                              <span className="eq-bar-s" />
                              <span className="eq-bar-s" />
                              <span className="eq-bar-s" />
                            </div>
                          )}
                        </div>
                        <div className="stitch-small-info">
                          <div className="stitch-small-title">{pl.title}</div>
                          <div className="stitch-small-artist">
                            {pl.author} • Saved
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Recently Played */}
            <section className="stitch-section">
              <div className="stitch-section-header">
                <h2 className="stitch-section-title">
                  <Disc3 size={20} />
                  <span>Recently Played</span>
                </h2>
                <button className="stitch-see-all" onClick={() => setView('queue')}>
                  Queue ({library.length}) →
                </button>
              </div>

              <div className="stitch-small-cards-scroll">
                {recentTracks.map((t) => {
                  const isThisPlaying = isPlaying && currentId === t.id
                  return (
                    <div
                      key={t.id}
                      className={`stitch-small-card ${isThisPlaying ? 'is-playing-card' : ''}`}
                      onClick={() => (isThisPlaying ? toggle() : play(t.id))}
                    >
                      <div
                        className="stitch-small-art"
                        style={{
                          background: t.thumbnail
                            ? `url(${t.thumbnail}) center/cover no-repeat`
                            : `linear-gradient(135deg, hsl(${t.hue || 260}, 75%, 40%), hsl(${(t.hue || 260) + 50}, 85%, 20%))`,
                        }}
                      >
                        <div className="stitch-small-art-overlay">
                          <button className="stitch-small-play" aria-label={`Play ${t.title}`}>
                            {isThisPlaying ? (
                              <Pause size={18} fill="#000" />
                            ) : (
                              <Play size={18} fill="#000" />
                            )}
                          </button>
                        </div>
                        {isThisPlaying && (
                          <div className="card-live-eq">
                            <span className="eq-bar-s" />
                            <span className="eq-bar-s" />
                            <span className="eq-bar-s" />
                          </div>
                        )}
                      </div>
                      <div className="stitch-small-info">
                        <div className="stitch-small-title">{t.title}</div>
                        <div className="stitch-small-artist">
                          {t.isLive ? 'Live Radio' : t.artist}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* Full Library */}
            <section className="stitch-section stitch-section-last">
              <div className="stitch-section-header">
                <h2 className="stitch-section-title">
                  <Headphones size={20} />
                  <span>Your Library</span>
                </h2>
              </div>
              <Library onOpenYouTubeModal={() => setIsYouTubeModalOpen(true)} />
            </section>
          </div>
        )}

        {view === 'search' && (
          <div className="stitch-view-page">
            <Library onOpenYouTubeModal={() => setIsYouTubeModalOpen(true)} />
          </div>
        )}
        {view === 'queue' && (
          <div className="stitch-view-page">
            <Queue />
          </div>
        )}
        {view === 'aidj' && (
          <div className="stitch-view-page">
            <AiDj />
          </div>
        )}
        {view === 'radio' && (
          <div className="stitch-view-page">
            <Radio />
          </div>
        )}
        {view === 'launch' && (
          <div className="stitch-view-page">
            <MusicLaunchpad onBack={() => setView('library')} />
          </div>
        )}
        {view === 'spotify' && (
          <div className="stitch-view-page">
            <SpotifyChannel onBack={() => setView('library')} />
          </div>
        )}
        {view === 'about' && (
          <div className="stitch-view-page">
            <AboutUs
              onExplore={() => setView('library')}
              onOpenRadio={() => setView('radio')}
              onOpenAiDj={() => setView('aidj')}
            />
          </div>
        )}
        {view === 'ytmusic' && (
          <div className="stitch-view-page ytm-view-container">
            <YouTubeMusicBrowser />
          </div>
        )}
        {view === 'world' && (
          <OpenWorldGame onExit={() => setView('library')} />
        )}
      </main>

      <PlayerBar seekTo={seekTo} />
      <VideoStreamPlayer />
      <LyricsView />
      <Sidebar view={view} setView={setView} />

      <ImportYouTubeModal
        isOpen={isYouTubeModalOpen}
        onClose={() => setIsYouTubeModalOpen(false)}
      />

      <AudioStudioModal />
      <ImmersiveMode />
    </div>
  )
}
