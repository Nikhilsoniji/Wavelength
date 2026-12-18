import { useEffect, useRef } from 'react'
import { usePlayerStore } from '../store/usePlayerStore'
import { youtubePlayer } from '../utils/youtubePlayer'
import { audioVisualizer } from '../utils/audioVisualizer'

/**
 * Hybrid Audio Engine
 * Coordinates seamless playback between native HTML5 Audio (local files, SoundHelix, live radio)
 * and the YouTube IFrame API (for YouTube tracks and playlists).
 *
 * Call this once at the top of <App>.
 */
export function useAudioEngine() {
  const audioRef = useRef(null)
  if (!audioRef.current && typeof window !== 'undefined') {
    audioRef.current = new Audio()
    audioRef.current.preload = 'metadata'
  }

  const currentTrack = usePlayerStore((s) => s.currentTrack())
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const volume = usePlayerStore((s) => s.volume)
  const muted = usePlayerStore((s) => s.muted)
  const setTime = usePlayerStore((s) => s.setTime)
  const setDuration = usePlayerStore((s) => s.setDuration)
  const next = usePlayerStore((s) => s.next)
  const pause = usePlayerStore((s) => s.pause)
  const repeat = usePlayerStore((s) => s.repeat)
  const playbackSpeed = usePlayerStore((s) => s.playbackSpeed)
  const eqBands = usePlayerStore((s) => s.eqBands)
  const sleepTimerMinutes = usePlayerStore((s) => s.sleepTimerMinutes)
  const sleepTimerEndsAt = usePlayerStore((s) => s.sleepTimerEndsAt)
  const clearSleepTimer = usePlayerStore((s) => s.clearSleepTimer)
  const crossfadeSeconds = usePlayerStore((s) => s.crossfadeSeconds)

  // Connect Web Audio Frequency Analyzer & Equalizer
  useEffect(() => {
    if (audioRef.current) {
      audioVisualizer.init(audioRef.current)
      audioVisualizer.setEqGains(eqBands)
    }
  }, [])

  useEffect(() => {
    audioVisualizer.setEqGains(eqBands)
  }, [eqBands])

  useEffect(() => {
    if (isPlaying) {
      audioVisualizer.resumeContext()
    }
  }, [isPlaying])

  // Playback Rate & Speed Shift synchronization
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed || 1.0
    }
    youtubePlayer.setPlaybackRate(playbackSpeed || 1.0)
  }, [playbackSpeed, currentTrack?.id])

  // Smart Sleep Timer Countdown & Volume Fade-out
  useEffect(() => {
    if (!sleepTimerEndsAt) {
      // Restore configured volume if timer was cleared or expired after fading
      const effectiveVolume = muted ? 0 : volume
      if (audioRef.current) audioRef.current.volume = effectiveVolume
      youtubePlayer.setVolume(effectiveVolume)
      return
    }
    const timer = setInterval(() => {
      const now = Date.now()
      const remainingMs = sleepTimerEndsAt - now
      if (remainingMs <= 0) {
        pause()
        clearSleepTimer()
        clearInterval(timer)
      } else if (remainingMs < 20000 && isPlaying) {
        const fadeRatio = Math.max(0, remainingMs / 20000)
        const fadedVolume = (muted ? 0 : volume) * fadeRatio
        if (audioRef.current) audioRef.current.volume = fadedVolume
        youtubePlayer.setVolume(fadedVolume)
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [sleepTimerEndsAt, isPlaying, volume, muted, pause, clearSleepTimer])

  // Initialize YouTube player callbacks
  useEffect(() => {
    youtubePlayer.init({
      onEnded: () => {
        if (usePlayerStore.getState().sleepTimerMinutes === 'endOfTrack') {
          pause()
          clearSleepTimer()
          return
        }
        if (usePlayerStore.getState().repeat === 'one') {
          youtubePlayer.seekTo(0)
          youtubePlayer.play()
        } else {
          next()
        }
      },
      onError: (code) => {
        console.warn('YouTube playback error, advancing track. Code:', code)
        next()
      },
    })
  }, [next, pause, clearSleepTimer])

  // Track Online / Offline connectivity status
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleOnline = () => usePlayerStore.getState().setIsOnline(true)
    const handleOffline = () => usePlayerStore.getState().setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Track changed -> Route to correct engine
  useEffect(() => {
    const audio = audioRef.current
    if (!currentTrack) return

    if (currentTrack.isYouTube) {
      // Pause HTML5 audio if it was running
      if (audio) {
        audio.pause()
      }
      if (currentTrack.duration) {
        setDuration(currentTrack.duration)
      }
      youtubePlayer.loadVideo(currentTrack.youtubeId, isPlaying)
    } else {
      // Pause YouTube player if running
      youtubePlayer.pause()

      if (audio && currentTrack.src && audio.src !== currentTrack.src) {
        audio.src = currentTrack.src
        audio.load()
      }
    }
  }, [currentTrack?.id])

  // Play / Pause command dispatch
  useEffect(() => {
    const audio = audioRef.current
    if (!currentTrack) return

    if (currentTrack.isYouTube) {
      if (audio) audio.pause()
      if (isPlaying) {
        youtubePlayer.play()
      } else {
        youtubePlayer.pause()
      }
    } else {
      youtubePlayer.pause()
      if (audio) {
        if (isPlaying) {
          audio.play().catch(() => {
            // Autoplay prevention fallback
          })
        } else {
          audio.pause()
        }
      }
    }
  }, [isPlaying, currentTrack?.id])

  // Volume & Mute synchronization across both engines
  useEffect(() => {
    const audio = audioRef.current
    const effectiveVolume = muted ? 0 : volume

    if (audio) {
      audio.volume = effectiveVolume
    }
    youtubePlayer.setVolume(effectiveVolume)
    youtubePlayer.setMuted(muted)
  }, [volume, muted])

  // Smart Crossfade Ramp-In on track transitions
  useEffect(() => {
    if (!isPlaying || !crossfadeSeconds || muted || volume <= 0) return
    const durationMs = crossfadeSeconds * 1000
    const start = performance.now()
    let rafId = null

    const step = (now) => {
      const progress = Math.min(1, (now - start) / durationMs)
      const ramped = volume * progress
      if (audioRef.current) audioRef.current.volume = ramped
      youtubePlayer.setVolume(ramped)
      if (progress < 1) {
        rafId = requestAnimationFrame(step)
      }
    }

    rafId = requestAnimationFrame(step)
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [currentTrack?.id, isPlaying, crossfadeSeconds])

  // HTML5 audio event listeners
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const onTimeUpdate = () => {
      if (!currentTrack?.isYouTube) {
        setTime(audio.currentTime)
      }
    }
    const onLoadedMetadata = () => {
      if (!currentTrack?.isYouTube && Number.isFinite(audio.duration)) {
        setDuration(audio.duration)
      }
    }
    const onEnded = () => {
      if (!currentTrack?.isYouTube) {
        if (usePlayerStore.getState().sleepTimerMinutes === 'endOfTrack') {
          pause()
          clearSleepTimer()
          return
        }
        if (repeat === 'one') {
          audio.currentTime = 0
          audio.play().catch(() => {})
        } else {
          next()
        }
      }
    }

    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('loadedmetadata', onLoadedMetadata)
    audio.addEventListener('ended', onEnded)

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      audio.removeEventListener('ended', onEnded)
    }
  }, [currentTrack?.isYouTube, repeat, next, setTime, setDuration])

  // YouTube audio polling heartbeat (for accurate currentTime & duration)
  useEffect(() => {
    if (!currentTrack?.isYouTube || !isPlaying) return

    const timer = setInterval(() => {
      const cur = youtubePlayer.getCurrentTime()
      const dur = youtubePlayer.getDuration()
      if (Number.isFinite(cur) && cur >= 0) {
        setTime(cur)
      }
      if (Number.isFinite(dur) && dur > 0) {
        setDuration(dur)
      }
    }, 250)

    return () => clearInterval(timer)
  }, [currentTrack?.isYouTube, isPlaying, setTime, setDuration])

  const seekTo = (seconds) => {
    if (currentTrack?.isYouTube) {
      youtubePlayer.seekTo(seconds)
      setTime(seconds)
    } else {
      const audio = audioRef.current
      if (audio) {
        audio.currentTime = seconds
        setTime(seconds)
      }
    }
  }

  // Cross-Browser MediaSession API integration (iOS Lock Screen, Android Notification & Hardware Keys)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    if (!currentTrack) return

    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: currentTrack.title || 'Wavelength Music',
        artist: currentTrack.artist || 'Wavelength',
        album: currentTrack.album || 'Wavelength Stream',
        artwork: [
          {
            src: currentTrack.thumbnail || currentTrack.cover || '/icon.svg',
            sizes: '512x512',
            type: 'image/jpeg',
          },
        ],
      })
    } catch {}

    const handlePlay = () => usePlayerStore.getState().play()
    const handlePause = () => usePlayerStore.getState().pause()
    const handleNext = () => usePlayerStore.getState().next()
    const handlePrev = () => usePlayerStore.getState().prev()
    const handleSeek = (details) => {
      if (details.seekTime != null) {
        seekTo(details.seekTime)
      }
    }

    try {
      navigator.mediaSession.setActionHandler('play', handlePlay)
      navigator.mediaSession.setActionHandler('pause', handlePause)
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev)
      navigator.mediaSession.setActionHandler('nexttrack', handleNext)
      navigator.mediaSession.setActionHandler('seekto', handleSeek)
    } catch {}
  }, [currentTrack?.id])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused'
    } catch {}
  }, [isPlaying])

  useEffect(() => {
    usePlayerStore.getState().setSeekToHandler(seekTo)
  }, [seekTo])

  return { seekTo }
}
