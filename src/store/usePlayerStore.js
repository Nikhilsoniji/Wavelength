import { create } from 'zustand'
import { tracks, enrichTrackMetadata } from '../data/tracks.js'
import { youtubePlayer } from '../utils/youtubePlayer.js'
import { getCurrentUser, signOutLocal } from '../utils/auth.js'
import {
  getUploadedTracks,
  getSavedPlaylists,
  savePlaylistRecord,
  saveYouTubeTracks,
  deletePlaylistRecord,
  saveUploadedTrack,
  saveTrackRecord,
  deleteUploadedTrack,
} from '../utils/db.js'
import {
  saveTrackToLaragon,
  deleteTrackFromLaragon,
  toggleFavoriteInLaragon,
  savePlaylistToLaragon,
  deletePlaylistFromLaragon,
} from '../utils/laragonDb.js'
import { fetchYouTubePlaylist } from '../utils/youtube.js'

function buildTracksMap(list) {
  const map = new Map()
  for (let i = 0; i < list.length; i++) {
    map.set(list[i].id, list[i])
  }
  return map
}

function buildQueueMap(ids) {
  const map = new Map()
  for (let i = 0; i < ids.length; i++) {
    map.set(ids[i], i)
  }
  return map
}

const initialTracks = tracks.map(enrichTrackMetadata)
const initialQueue = initialTracks.map((t) => t.id)
const initialTracksById = buildTracksMap(initialTracks)
const initialQueueMap = buildQueueMap(initialQueue)

const AUDIO_PREFS_KEY = 'wavelength_audio_prefs'
const LIKED_TRACKS_KEY = 'wavelength_liked_tracks'
const PLAY_HISTORY_KEY = 'wavelength_play_history'

export const LISTENING_MODES = [
  { id: 'studio', label: 'Studio', icon: '🎚️', speed: 1.0, eqPreset: 'flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Bass Club', icon: '💥', speed: 1.0, eqPreset: 'bass', bands: [8, 7, 5, 2, 0, 0, 0, 0, 1, 2] },
  { id: 'spatial', label: '3D Spatial', icon: '🎧', speed: 1.0, eqPreset: 'spatial', bands: [4, 3, 2, 1, 0, 1, 3, 5, 6, 7] },
  { id: 'slowed', label: 'Slowed', icon: '🌙', speed: 0.85, eqPreset: 'acoustic', bands: [3, 4, 5, 4, 2, 1, 1, 2, 3, 3] },
  { id: 'nightcore', label: 'Nightcore', icon: '⚡', speed: 1.25, eqPreset: 'edm', bands: [7, 6, 4, 1, -1, -2, 2, 5, 6, 7] },
  { id: 'mellow', label: 'Late Night', icon: '🕯️', speed: 1.0, eqPreset: 'mellow', bands: [2, 2, 1, 0, 0, -1, -2, -3, -5, -7] },
]

function readJson(key, fallback) {
  if (typeof localStorage === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

function loadLikedIds() {
  const parsed = readJson(LIKED_TRACKS_KEY, [])
  return Array.isArray(parsed) ? parsed : []
}

function saveAudioPrefs(state) {
  writeJson(AUDIO_PREFS_KEY, {
    volume: state.volume,
    shuffle: state.shuffle,
    repeat: state.repeat,
    playbackSpeed: state.playbackSpeed,
    eqPreset: state.eqPreset,
    eqBands: state.eqBands,
    crossfadeSeconds: state.crossfadeSeconds,
  })
}

const savedPrefs = readJson(AUDIO_PREFS_KEY, {})
const initialLikedIds = loadLikedIds()
const savedHistory = readJson(PLAY_HISTORY_KEY, { historyIds: [], totalPlays: 0 })
const initialHistoryIds = Array.isArray(savedHistory?.historyIds) ? savedHistory.historyIds : []
const initialTotalPlays = typeof savedHistory?.totalPlays === 'number' ? savedHistory.totalPlays : 0

// O(K) incremental merge using existing O(1) tracksById Map
function mergeNewTracks(state, incomingTracks, append = false) {
  if (!Array.isArray(incomingTracks) || incomingTracks.length === 0) {
    return { newTracks: [], library: state.library, tracksById: state.tracksById }
  }
  const newTracks = []
  const updatedMap = new Map(state.tracksById)
  for (let i = 0; i < incomingTracks.length; i++) {
    const raw = incomingTracks[i]
    if (!raw || !raw.id || updatedMap.has(raw.id)) continue
    const enriched = enrichTrackMetadata(raw)
    updatedMap.set(enriched.id, enriched)
    newTracks.push(enriched)
  }
  if (newTracks.length === 0) {
    return { newTracks, library: state.library, tracksById: state.tracksById }
  }
  const library = append ? [...state.library, ...newTracks] : [...newTracks, ...state.library]
  return { newTracks, library, tracksById: updatedMap }
}

// This store is the single source of truth for "what should be playing."
// The actual <audio> element (in useAudioEngine) reads from and writes back
// to this store, so any component — the mini player bar, the queue, a track
// row's play button — can trigger or reflect playback without prop drilling,
// and without ever needing to remount the <audio> tag itself.

export const usePlayerStore = create((set, get) => ({
  currentUser: getCurrentUser(),
  setCurrentUser: (user) => set({ currentUser: user }),
  logout: () => {
    signOutLocal()
    set({ currentUser: null })
  },
  library: initialTracks,
  tracksById: initialTracksById,
  queue: initialQueue,
  queueIndexMap: initialQueueMap,
  currentId: initialTracks[0]?.id || '',
  isPlaying: false,
  currentTime: 0,
  duration: initialTracks[0]?.duration || 180,
  volume: typeof savedPrefs.volume === 'number' ? savedPrefs.volume : 0.8,
  muted: false,
  shuffle: Boolean(savedPrefs.shuffle),
  repeat: savedPrefs.repeat || 'off', // 'off' | 'all' | 'one'
  searchQuery: '',
  savedPlaylists: [],
  isOnline: typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' ? navigator.onLine : true,
  isOfflineSimulated: false,
  offlineWarning: null,

  // Video Streaming State
  isVideoMode: false,
  videoDisplayMode: 'audio', // 'audio' | 'embedded' | 'pip' | 'fullscreen'
  videoTargetRect: null,

  // Synchronized Live Lyrics State
  isLyricsOpen: false,
  setIsLyricsOpen: (isOpen) => set({ isLyricsOpen: isOpen }),
  toggleLyrics: () => set((s) => ({ isLyricsOpen: !s.isLyricsOpen })),

  // Audio Studio & Master Equalizer State
  isStudioOpen: false,
  setIsStudioOpen: (isOpen) => set({ isStudioOpen: isOpen }),
  toggleStudio: () => set((s) => ({ isStudioOpen: !s.isStudioOpen })),

  // Immersive Zen Music Mode
  isImmersiveMode: false,
  setIsImmersiveMode: (isOpen) => set({ isImmersiveMode: isOpen }),
  toggleImmersiveMode: () => set((s) => ({ isImmersiveMode: !s.isImmersiveMode })),

  // Persisted Favorites / Liked Tracks (O(1) Set lookup)
  likedIds: initialLikedIds,
  likedSet: new Set(initialLikedIds),
  toggleLike: (trackId) => {
    if (!trackId) return
    set((state) => {
      const nextSet = new Set(state.likedSet)
      const exists = nextSet.has(trackId)
      if (exists) {
        nextSet.delete(trackId)
      } else {
        nextSet.add(trackId)
      }
      const nextIds = exists
        ? state.likedIds.filter((id) => id !== trackId)
        : [trackId, ...state.likedIds]
      writeJson(LIKED_TRACKS_KEY, nextIds)
      toggleFavoriteInLaragon(trackId).catch(() => {})
      return { likedIds: nextIds, likedSet: nextSet }
    })
  },
  isLiked: (trackId) => get().likedSet.has(trackId),

  // One-Tap Listening Mode Switcher
  applyListeningMode: (modeId) => {
    const mode = LISTENING_MODES.find((m) => m.id === modeId)
    if (!mode) return
    set({
      playbackSpeed: mode.speed,
      eqPreset: mode.eqPreset,
      eqBands: [...mode.bands],
    })
    saveAudioPrefs(get())
  },

  // Playback Speed & Pitch Control (Slowed+Reverb 0.85x, Nightcore 1.25x)
  playbackSpeed: typeof savedPrefs.playbackSpeed === 'number' ? savedPrefs.playbackSpeed : 1.0,
  setPlaybackSpeed: (speed) => {
    set({ playbackSpeed: Math.max(0.5, Math.min(2.0, speed)) })
    saveAudioPrefs(get())
  },

  // 10-Band Master Parametric Equalizer (-12dB to +12dB)
  eqPreset: savedPrefs.eqPreset || 'flat',
  eqBands: Array.isArray(savedPrefs.eqBands) && savedPrefs.eqBands.length === 10
    ? savedPrefs.eqBands
    : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  setEqBand: (index, gainDb) => {
    set((state) => {
      const updated = [...state.eqBands]
      updated[index] = Math.max(-12, Math.min(12, gainDb))
      return { eqBands: updated, eqPreset: 'custom' }
    })
    saveAudioPrefs(get())
  },
  setEqPreset: (presetId, bands) => {
    set({ eqPreset: presetId, eqBands: [...bands] })
    saveAudioPrefs(get())
  },
  resetEq: () => {
    set({ eqPreset: 'flat', eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })
    saveAudioPrefs(get())
  },

  // Smart Crossfade (0 | 3 | 5 | 8 seconds)
  crossfadeSeconds: typeof savedPrefs.crossfadeSeconds === 'number' ? savedPrefs.crossfadeSeconds : 0,
  setCrossfadeSeconds: (seconds) => {
    const clamped = Math.max(0, Math.min(12, Number(seconds) || 0))
    set({ crossfadeSeconds: clamped })
    saveAudioPrefs(get())
  },

  // Recently Played History & Listening Insights
  historyIds: initialHistoryIds,
  totalPlays: initialTotalPlays,
  recordPlay: (trackId) => {
    if (!trackId) return
    set((state) => {
      const nextHistory = [trackId, ...state.historyIds.filter((id) => id !== trackId)].slice(0, 25)
      const nextTotal = state.totalPlays + 1
      writeJson(PLAY_HISTORY_KEY, { historyIds: nextHistory, totalPlays: nextTotal })
      return { historyIds: nextHistory, totalPlays: nextTotal }
    })
  },
  clearHistory: () => {
    writeJson(PLAY_HISTORY_KEY, { historyIds: [], totalPlays: 0 })
    set({ historyIds: [], totalPlays: 0 })
  },

  // Smart Sleep Timer State & Actions
  sleepTimerMinutes: null,
  sleepTimerEndsAt: null,
  setSleepTimer: (minutes) => {
    if (!minutes) {
      set({ sleepTimerMinutes: null, sleepTimerEndsAt: null })
      return
    }
    if (minutes === 'endOfTrack') {
      set({ sleepTimerMinutes: 'endOfTrack', sleepTimerEndsAt: null })
      return
    }
    const endsAt = Date.now() + minutes * 60 * 1000
    set({ sleepTimerMinutes: minutes, sleepTimerEndsAt: endsAt })
  },
  clearSleepTimer: () => set({ sleepTimerMinutes: null, sleepTimerEndsAt: null }),

  // Global Seek To Integration
  seekToHandler: null,
  setSeekToHandler: (fn) => set({ seekToHandler: fn }),
  seekTo: (seconds) => {
    const handler = get().seekToHandler
    if (typeof handler === 'function') {
      handler(seconds)
    }
  },

  setVideoDisplayMode: (mode, targetRect = null) => {
    set({
      videoDisplayMode: mode,
      isVideoMode: mode !== 'audio',
      videoTargetRect: targetRect,
    })
    youtubePlayer.setVideoMode(mode, targetRect)
  },

  toggleVideoMode: (defaultMode = 'pip') => {
    const { isVideoMode, videoDisplayMode } = get()
    if (isVideoMode) {
      set({ isVideoMode: false, videoDisplayMode: 'audio' })
      youtubePlayer.setVideoMode('audio')
    } else {
      const newMode = videoDisplayMode !== 'audio' ? videoDisplayMode : defaultMode
      set({ isVideoMode: true, videoDisplayMode: newMode })
      youtubePlayer.setVideoMode(newMode)
    }
  },

  playVideoStream: (trackOrId, initialMode = 'pip') => {
    const target = typeof trackOrId === 'object'
      ? trackOrId
      : get().tracksById.get(trackOrId) || get().library.find((t) => t.id === trackOrId)
    if (!target) return

    const enriched = enrichTrackMetadata(target)
    const { library, tracksById } = get()
    if (!tracksById.has(enriched.id)) {
      const updatedLib = [enriched, ...library]
      const updatedMap = new Map(tracksById)
      updatedMap.set(enriched.id, enriched)
      const updatedQueue = [enriched.id, ...get().queue]
      set({
        library: updatedLib,
        tracksById: updatedMap,
        queue: updatedQueue,
        queueIndexMap: buildQueueMap(updatedQueue),
      })
    }

    get().play(enriched.id)
    set({
      isVideoMode: true,
      videoDisplayMode: initialMode,
    })
    youtubePlayer.setVideoMode(initialMode)
  },

  setIsOnline: (status) => set({ isOnline: status }),
  toggleOfflineSimulation: () =>
    set((s) => ({
      isOfflineSimulated: !s.isOfflineSimulated,
      offlineWarning: null,
    })),
  dismissOfflineWarning: () => set({ offlineWarning: null }),
  isEffectiveOffline: () => !get().isOnline || get().isOfflineSimulated,

  // O(1) Instant Hash Map Lookup
  currentTrack: () => {
    const { tracksById, currentId, library } = get()
    return tracksById.get(currentId) || library[0]
  },

  play: (id) => {
    const targetId = id || get().currentId
    const targetTrack = get().tracksById.get(targetId) || get().library.find((t) => t.id === targetId)

    if (targetTrack?.isVideoStream) {
      if (!get().isVideoMode) {
        set({ isVideoMode: true, videoDisplayMode: 'pip' })
        youtubePlayer.setVideoMode('pip')
      }
    }

    // When offline, if user clicks a YouTube-only stream, fallback to offline audio
    if (get().isEffectiveOffline() && targetTrack?.isYouTube && !targetTrack.src) {
      const offlineFallback = get().library.find(
        (t) => t.isOfflineReady || t.isUploaded || t.src || t.blob
      )
      set({
        offlineWarning: {
          trackTitle: targetTrack.title,
          fallbackTitle: offlineFallback ? offlineFallback.title : 'Wavelength Horizon',
        },
      })
      if (offlineFallback) {
        set({ currentId: offlineFallback.id, isPlaying: true, currentTime: 0 })
      }
      return
    }

    set({ offlineWarning: null })

    if (targetId && targetId !== get().currentId) {
      set({ currentId: targetId, isPlaying: true, currentTime: 0 })
      get().recordPlay(targetId)
    } else {
      set({ isPlaying: true })
      if (targetId) get().recordPlay(targetId)
    }
  },
  pause: () => set({ isPlaying: false }),
  toggle: () => set((s) => ({ isPlaying: !s.isPlaying })),

  setTime: (t) => set({ currentTime: t }),
  setDuration: (d) => set({ duration: d }),
  setVolume: (v) => {
    set({ volume: v, muted: v === 0 })
    saveAudioPrefs(get())
  },
  toggleMute: () => set((s) => ({ muted: !s.muted })),

  toggleShuffle: () => {
    set((s) => ({ shuffle: !s.shuffle }))
    saveAudioPrefs(get())
  },
  cycleRepeat: () => {
    set((s) => ({
      repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off',
    }))
    saveAudioPrefs(get())
  },

  // O(1) Queue indexing
  setQueue: (ids) => set({ queue: ids, queueIndexMap: buildQueueMap(ids) }),

  clearQueue: () => {
    const { currentId } = get()
    const nextQueue = currentId ? [currentId] : []
    set({ queue: nextQueue, queueIndexMap: buildQueueMap(nextQueue) })
  },

  shuffleQueue: () => {
    const { queue, currentId } = get()
    if (queue.length <= 1) return
    const others = queue.filter((id) => id !== currentId)
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]]
    }
    const newQueue = currentId ? [currentId, ...others] : others
    set({ queue: newQueue, queueIndexMap: buildQueueMap(newQueue) })
  },

  removeFromQueue: (trackId) => {
    const { queue, currentId } = get()
    if (trackId === currentId) return
    const newQueue = queue.filter((id) => id !== trackId)
    set({ queue: newQueue, queueIndexMap: buildQueueMap(newQueue) })
  },

  next: () => {
    const { queue, queueIndexMap, currentId, shuffle } = get()
    if (queue.length === 0) return
    const idx = queueIndexMap?.get(currentId) ?? queue.indexOf(currentId)
    if (shuffle) {
      if (queue.length === 1) {
        set({ currentId: queue[0], currentTime: 0, isPlaying: true })
        return
      }
      let nextIdx = Math.floor(Math.random() * (queue.length - 1))
      if (idx !== -1 && nextIdx >= idx) nextIdx++
      const nextId = queue[nextIdx]
      set({ currentId: nextId, currentTime: 0, isPlaying: true })
      get().recordPlay(nextId)
      return
    }
    const nextId = queue[(idx + 1) % queue.length]
    set({ currentId: nextId, currentTime: 0, isPlaying: true })
    get().recordPlay(nextId)
  },

  prev: () => {
    const { queue, queueIndexMap, currentId, currentTime } = get()
    if (currentTime > 3) {
      get().seekTo(0)
      set({ currentTime: 0 })
      return
    }
    const idx = queueIndexMap?.get(currentId) ?? queue.indexOf(currentId)
    const prevId = queue[(idx - 1 + queue.length) % queue.length]
    set({ currentId: prevId, currentTime: 0, isPlaying: true })
    get().recordPlay(prevId)
  },

  setSearchQuery: (q) => set({ searchQuery: q }),

  // IndexedDB persistent storage actions
  loadSavedTracks: async () => {
    try {
      const savedRecords = await getUploadedTracks()
      if (!savedRecords || savedRecords.length === 0) return

      const parsedTracks = savedRecords.map((rec) => {
        if (rec.isYouTube) {
          return { ...rec }
        }
        if (rec.blob) {
          const { blob, ...meta } = rec
          const src = URL.createObjectURL(blob)
          return { ...meta, src, blobUrl: src, isUploaded: true }
        }
        return rec
      })

      // Filter out any legacy SoundHelix demo tracks that might have been saved in old sessions
      const validSaved = parsedTracks.filter(
        (t) => !/^t[1-9]$/.test(t.id) && !t.src?.includes('SoundHelix')
      )

      const existingIds = new Set(validSaved.map((t) => t.id))
      const defaultTracks = tracks.filter((t) => !existingIds.has(t.id))
      const combinedLibrary = [...validSaved, ...defaultTracks].map(enrichTrackMetadata)
      const tracksById = buildTracksMap(combinedLibrary)
      const queue = combinedLibrary.map((t) => t.id)

      set({
        library: combinedLibrary,
        tracksById,
        queue,
        queueIndexMap: buildQueueMap(queue),
      })
    } catch (err) {
      console.error('Failed to load saved tracks from IndexedDB:', err)
    }
  },

  loadSavedPlaylists: async () => {
    try {
      const playlists = await getSavedPlaylists()
      if (!playlists || !Array.isArray(playlists)) return

      const allPlaylistTracks = []
      playlists.forEach((pl) => {
        if (Array.isArray(pl.tracks)) {
          allPlaylistTracks.push(...pl.tracks)
        }
      })

      set((state) => {
        const merged = mergeNewTracks(state, allPlaylistTracks)
        return {
          savedPlaylists: playlists,
          library: merged.library,
          tracksById: merged.tracksById,
        }
      })
    } catch (err) {
      console.error('Failed to load saved playlists:', err)
    }
  },

  savePlaylist: async (playlist) => {
    try {
      await savePlaylistRecord(playlist)
      savePlaylistToLaragon(playlist).catch(() => {})
      if (playlist.tracks && playlist.tracks.length > 0) {
        await saveYouTubeTracks(playlist.tracks)
      }

      set((state) => {
        const existing = state.savedPlaylists.filter((p) => p.id !== playlist.id)
        const updatedPlaylists = [playlist, ...existing]
        const merged = mergeNewTracks(state, playlist.tracks)

        return {
          savedPlaylists: updatedPlaylists,
          library: merged.library,
          tracksById: merged.tracksById,
        }
      })
    } catch (err) {
      console.error('Failed to save playlist:', err)
    }
  },

  playPlaylist: (playlistOrId, startTrackIndex = 0) => {
    const { savedPlaylists, library, tracksById } = get()
    const targetPlaylist = typeof playlistOrId === 'object'
      ? playlistOrId
      : savedPlaylists.find((p) => p.id === playlistOrId || p.playlistId === playlistOrId)

    if (!targetPlaylist || !Array.isArray(targetPlaylist.tracks) || targetPlaylist.tracks.length === 0) {
      console.warn('Playlist not found or has no tracks:', playlistOrId)
      return
    }

    const playlistTracks = targetPlaylist.tracks.map(enrichTrackMetadata)
    const merged = mergeNewTracks({ library, tracksById }, playlistTracks)
    const queue = playlistTracks.map((t) => t.id)
    const startTrack = playlistTracks[startTrackIndex] || playlistTracks[0]

    set({
      library: merged.library,
      tracksById: merged.tracksById,
      queue,
      queueIndexMap: buildQueueMap(queue),
      currentId: startTrack.id,
      isPlaying: true,
      currentTime: 0,
    })
  },

  deletePlaylist: async (playlistId) => {
    try {
      await deletePlaylistRecord(playlistId)
      deletePlaylistFromLaragon(playlistId).catch(() => {})

      set((state) => ({
        savedPlaylists: state.savedPlaylists.filter((p) => p.id !== playlistId && p.playlistId !== playlistId),
      }))
    } catch (err) {
      console.error('Failed to delete playlist:', err)
    }
  },

  importYouTubePlaylist: async (urlOrId, autoPlay = true) => {

    const result = await fetchYouTubePlaylist(urlOrId)
    if (!result || !result.tracks || result.tracks.length === 0) {
      throw new Error('No tracks found in this playlist.')
    }

    const enrichedTracks = result.tracks.map(enrichTrackMetadata)
    const playlistEntity = {
      id: result.id || `yt_pl_${result.playlistId || Date.now()}`,
      playlistId: result.playlistId || '',
      title: result.title || 'YouTube Playlist',
      author: result.author || 'YouTube',
      thumbnail: result.thumbnail || enrichedTracks[0]?.thumbnail || '',
      trackCount: enrichedTracks.length,
      tracks: enrichedTracks,
      savedAt: Date.now(),
      url: typeof urlOrId === 'string' ? urlOrId : '',
      isYouTube: true,
    }

    // Save tracks & playlist to IndexedDB + localStorage forever
    await saveYouTubeTracks(enrichedTracks)
    await savePlaylistRecord(playlistEntity)

    set((state) => {
      const existingPlaylists = state.savedPlaylists.filter((p) => p.id !== playlistEntity.id)
      const updatedPlaylists = [playlistEntity, ...existingPlaylists]
      const merged = mergeNewTracks(state, enrichedTracks)

      if (merged.newTracks.length === 0) {
        if (autoPlay && enrichedTracks[0]) {
          const queue = enrichedTracks.map((t) => t.id)
          return {
            savedPlaylists: updatedPlaylists,
            queue,
            queueIndexMap: buildQueueMap(queue),
            currentId: enrichedTracks[0].id,
            isPlaying: true,
            currentTime: 0,
          }
        }
        return { savedPlaylists: updatedPlaylists }
      }

      const firstId = merged.newTracks[0]?.id || state.currentId
      const queue = autoPlay ? enrichedTracks.map((t) => t.id) : merged.library.map((t) => t.id)

      return {
        savedPlaylists: updatedPlaylists,
        library: merged.library,
        tracksById: merged.tracksById,
        queue,
        queueIndexMap: buildQueueMap(queue),
        currentId: autoPlay ? firstId : state.currentId,
        isPlaying: autoPlay ? true : state.isPlaying,
        currentTime: autoPlay ? 0 : state.currentTime,
      }
    })

    return result
  },

  addUploadedTrack: async (file) => {
    try {
      const id = 'user_track_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7)
      const title = file.name.replace(/\.[^/.]+$/, '') || 'Untitled Track'

      // Get audio duration using HTML Audio element
      const tempAudio = new Audio()
      const objectUrl = URL.createObjectURL(file)
      tempAudio.src = objectUrl

      const duration = await new Promise((resolve) => {
        tempAudio.onloadedmetadata = () => resolve(Math.round(tempAudio.duration) || 180)
        tempAudio.onerror = () => resolve(180)
      })

      const trackMetadata = {
        id,
        title,
        artist: 'My Uploads',
        album: 'Local Storage',
        duration,
        hue: Math.floor(Math.random() * 360),
        isUploaded: true,
      }

      await saveUploadedTrack(trackMetadata, file)

      const newTrack = enrichTrackMetadata({
        ...trackMetadata,
        src: objectUrl,
        blobUrl: objectUrl,
      })

      set((state) => {
        const updatedLibrary = [newTrack, ...state.library]
        const updatedMap = new Map(state.tracksById)
        updatedMap.set(newTrack.id, newTrack)
        const updatedQueue = updatedLibrary.map((t) => t.id)
        return {
          library: updatedLibrary,
          tracksById: updatedMap,
          queue: updatedQueue,
          queueIndexMap: buildQueueMap(updatedQueue),
          currentId: id,
          isPlaying: true,
          currentTime: 0,
        }
      })
    } catch (err) {
      console.error('Failed to add uploaded track:', err)
    }
  },

  saveTrackToDb: async (track) => {
    try {
      await saveTrackRecord(track)
      saveTrackToLaragon(track).catch(() => {})
      return true
    } catch (err) {
      console.error('Failed to save track to IndexedDB:', err)
      return false
    }
  },

  deleteTrack: async (id) => {
    try {
      await deleteUploadedTrack(id)
      deleteTrackFromLaragon(id).catch(() => {})

      set((state) => {
        const target = state.tracksById.get(id) || state.library.find((t) => t.id === id)
        if (target && target.blobUrl) {
          URL.revokeObjectURL(target.blobUrl)
        }

        const updatedLibrary = state.library.filter((t) => t.id !== id)
        const updatedMap = new Map(state.tracksById)
        updatedMap.delete(id)
        const updatedQueue = state.queue.filter((qId) => qId !== id)
        const nextCurrentId = state.currentId === id ? (updatedLibrary[0]?.id ?? null) : state.currentId

        return {
          library: updatedLibrary,
          tracksById: updatedMap,
          queue: updatedQueue,
          queueIndexMap: buildQueueMap(updatedQueue),
          currentId: nextCurrentId,
          isPlaying: state.currentId === id ? false : state.isPlaying,
        }
      })
    } catch (err) {
      console.error('Failed to delete track:', err)
    }
  },

  loadRadioStations: async () => {
    try {
      const { fetchIndianRadioStations } = await import('../utils/api')
      const fetchedStations = await fetchIndianRadioStations()
      if (!fetchedStations || fetchedStations.length === 0) return

      set((state) => {
        const merged = mergeNewTracks(state, fetchedStations, true)
        if (merged.newTracks.length === 0) return {}

        const queue = merged.library.map((t) => t.id)
        return {
          library: merged.library,
          tracksById: merged.tracksById,
          queue,
          queueIndexMap: buildQueueMap(queue),
        }
      })
    } catch (err) {
      console.error('Failed to load radio stations:', err)
    }
  },
})
)
