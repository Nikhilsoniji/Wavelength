/**
 * Optional Laragon MySQL + PHP REST API Bridge.
 * Automatically probes Laragon on localhost (or VITE_LARAGON_API_URL) with a fast timeout,
 * falling back cleanly to IndexedDB when Laragon is offline.
 */

const DEFAULT_LARAGON_URL = 'http://localhost/wavelength-api/index.php'

export function getLaragonApiUrl() {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_LARAGON_API_URL) {
    return import.meta.env.VITE_LARAGON_API_URL
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname
    if (host === 'localhost' || host === '127.0.0.1') {
      return DEFAULT_LARAGON_URL
    }
  }
  return ''
}

async function requestLaragon(action, options = {}) {
  const baseUrl = getLaragonApiUrl()
  if (!baseUrl || typeof fetch === 'undefined') return null

  const separator = baseUrl.includes('?') ? '&' : '?'
  const url = `${baseUrl}${separator}action=${encodeURIComponent(action)}`

  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      signal: AbortSignal.timeout(2500),
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

export async function getLaragonStats() {
  const data = await requestLaragon('stats', { method: 'GET' })
  if (!data || !data.connected) {
    return {
      connected: false,
      engine: 'Laragon MySQL',
      tracksCount: 0,
      playlistsCount: 0,
      favoritesCount: 0,
      dbTrackIds: new Set(),
    }
  }
  return {
    ...data,
    dbTrackIds: new Set(Array.isArray(data.dbTrackIds) ? data.dbTrackIds : []),
  }
}

export async function syncTracksToLaragon(tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0) return null
  return requestLaragon('sync_tracks', {
    method: 'POST',
    body: JSON.stringify({ tracks }),
  })
}

export async function saveTrackToLaragon(track) {
  if (!track?.id) return null
  return requestLaragon('save_track', {
    method: 'POST',
    body: JSON.stringify(track),
  })
}

export async function deleteTrackFromLaragon(id) {
  if (!id) return null
  return requestLaragon(`delete_track&id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export async function toggleFavoriteInLaragon(trackId) {
  if (!trackId) return null
  return requestLaragon('toggle_favorite', {
    method: 'POST',
    body: JSON.stringify({ trackId }),
  })
}

export async function savePlaylistToLaragon(playlist) {
  if (!playlist?.id) return null
  return requestLaragon('save_playlist', {
    method: 'POST',
    body: JSON.stringify(playlist),
  })
}

export async function deletePlaylistFromLaragon(id) {
  if (!id) return null
  return requestLaragon(`delete_playlist&id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}
