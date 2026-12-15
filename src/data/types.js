/**
 * Unified Data Types & Schema Registry for Wavelength.
 * Single source of truth for all audio, video, playlist, EQ, lyrics, auth, and store data shapes.
 */

/** @typedef {'off' | 'all' | 'one'} RepeatMode */
/** @typedef {'audio' | 'embedded' | 'pip' | 'fullscreen'} VideoDisplayMode */
/** @typedef {null | number | 'endOfTrack'} SleepTimerSetting */

/**
 * @typedef {Object} Track
 * @property {string} id
 * @property {string} title
 * @property {string} artist
 * @property {string} album
 * @property {string} genre
 * @property {number} duration - Duration in seconds (0 for live streams)
 * @property {number} [hue] - Accent HSL hue (0-360)
 * @property {string} [category] - e.g. 'Bollywood' | 'Hollywood'
 * @property {string} [src] - Audio stream or local asset URL
 * @property {string} [blobUrl] - Object URL for uploaded audio
 * @property {string} [thumbnail] - Artwork URL
 * @property {string} [cover] - Fallback cover URL
 * @property {boolean} [isYouTube]
 * @property {string} [youtubeId]
 * @property {boolean} [isVideoStream]
 * @property {boolean} [isLive]
 * @property {boolean} [isOfflineReady]
 * @property {boolean} [isUploaded]
 * @property {string} [formattedDuration] - Pre-computed MM:SS string
 * @property {string} [_searchToken] - Pre-computed lowercase search index
 */

/**
 * @typedef {Object} Playlist
 * @property {string} id
 * @property {string} [playlistId]
 * @property {string} title
 * @property {string} [author]
 * @property {string} [thumbnail]
 * @property {number} trackCount
 * @property {Track[]} tracks
 * @property {number} savedAt
 * @property {string} [url]
 * @property {boolean} [isYouTube]
 */

/**
 * @typedef {Object} LyricLine
 * @property {string} id
 * @property {number} time - Start timestamp in seconds
 * @property {number} [endTime] - End timestamp in seconds
 * @property {number} [duration] - Line duration in seconds
 * @property {string} text
 */

/**
 * @typedef {Object} ListeningMode
 * @property {string} id
 * @property {string} label
 * @property {string} icon
 * @property {number} speed - Playback rate (0.5 - 2.0)
 * @property {string} eqPreset
 * @property {number[]} bands - 10-band EQ gains in dB (-12 to +12)
 */

/**
 * @typedef {Object} AudioPrefs
 * @property {number} volume - 0.0 to 1.0
 * @property {boolean} shuffle
 * @property {RepeatMode} repeat
 * @property {number} playbackSpeed - 0.5 to 2.0
 * @property {string} eqPreset
 * @property {number[]} eqBands - Length 10
 */

/**
 * @typedef {Object} UserSession
 * @property {string} id
 * @property {string} name
 * @property {string} email
 * @property {string} [provider]
 * @property {number} [createdAt]
 */

/**
 * @typedef {Object} OfflineWarning
 * @property {string} trackTitle
 * @property {string} fallbackTitle
 */

/**
 * @typedef {Object} SpectrumFrame
 * @property {number[]} bars - Normalized 0..1 bar heights
 * @property {number[]} peaks - Normalized 0..1 peak hold levels
 * @property {number} bassLevel
 * @property {number} trebleLevel
 */

export const DATA_TYPES = {
  RepeatMode: ['off', 'all', 'one'],
  VideoDisplayMode: ['audio', 'embedded', 'pip', 'fullscreen'],
  TrackRequiredFields: ['id', 'title', 'artist', 'album', 'genre', 'duration'],
  EqBandCount: 10,
  EqGainRange: [-12, 12],
  PlaybackSpeedRange: [0.5, 2.0],
}

export function isValidTrack(track) {
  if (!track || typeof track !== 'object') return false
  return (
    typeof track.id === 'string' &&
    track.id.length > 0 &&
    typeof track.title === 'string' &&
    typeof track.artist === 'string' &&
    typeof track.duration === 'number'
  )
}

export function isValidPlaylist(playlist) {
  if (!playlist || typeof playlist !== 'object') return false
  return (
    typeof playlist.id === 'string' &&
    typeof playlist.title === 'string' &&
    Array.isArray(playlist.tracks)
  )
}

export function isValidAudioPrefs(prefs) {
  if (!prefs || typeof prefs !== 'object') return false
  return (
    typeof prefs.volume === 'number' &&
    prefs.volume >= 0 &&
    prefs.volume <= 1 &&
    typeof prefs.shuffle === 'boolean' &&
    DATA_TYPES.RepeatMode.includes(prefs.repeat) &&
    typeof prefs.playbackSpeed === 'number' &&
    prefs.playbackSpeed >= DATA_TYPES.PlaybackSpeedRange[0] &&
    prefs.playbackSpeed <= DATA_TYPES.PlaybackSpeedRange[1] &&
    Array.isArray(prefs.eqBands) &&
    prefs.eqBands.length === DATA_TYPES.EqBandCount
  )
}
