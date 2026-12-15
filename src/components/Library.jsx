import { useEffect, useMemo, useState, useCallback } from 'react'
import { usePlayerStore } from '../store/usePlayerStore'
import { getDatabaseStats, saveYouTubeTracks } from '../utils/db'
import { getLaragonStats, syncTracksToLaragon } from '../utils/laragonDb'
import { haptics } from '../utils/haptics'
import TrackRow from './TrackRow'
import SearchBar from './SearchBar'
import AlbumArt from './AlbumArt'
import {
  Disc3,
  Clock,
  Youtube,
  Play,
  Pause,
  LayoutGrid,
  List,
  Table2,
  Database,
  RefreshCw,
  Heart,
  Trash2,
  HardDriveDownload,
  ArrowUpDown,
} from 'lucide-react'

function getTrackSource(track) {
  if (track.isVideoStream) return 'Live Video'
  if (track.isLive) return 'Live Radio'
  if (track.isYouTube) return 'YouTube'
  if (track.isUploaded) return 'Local Upload'
  if (track.isOfflineReady) return 'Offline WAV'
  return 'Catalog'
}

export default function Library({ onOpenYouTubeModal }) {
  const library = usePlayerStore((s) => s.library)
  const currentId = usePlayerStore((s) => s.currentId)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const play = usePlayerStore((s) => s.play)
  const toggle = usePlayerStore((s) => s.toggle)
  const searchQuery = usePlayerStore((s) => s.searchQuery)
  const savedPlaylists = usePlayerStore((s) => s.savedPlaylists)
  const playPlaylist = usePlayerStore((s) => s.playPlaylist)
  const likedSet = usePlayerStore((s) => s.likedSet)
  const toggleLike = usePlayerStore((s) => s.toggleLike)
  const saveTrackToDb = usePlayerStore((s) => s.saveTrackToDb)
  const deleteTrack = usePlayerStore((s) => s.deleteTrack)

  const [activeCategoryFilter, setActiveCategoryFilter] = useState('all')
  const [sortBy, setSortBy] = useState({ key: 'index', dir: 'asc' })
  const [dbStats, setDbStats] = useState({
    connected: false,
    dbName: 'wavelength_db',
    version: 3,
    tracksCount: 0,
    playlistsCount: 0,
    usersCount: 0,
    dbTrackIds: new Set(),
  })
  const [laragonStats, setLaragonStats] = useState({
    connected: false,
    tracksCount: 0,
    dbTrackIds: new Set(),
  })
  const [isSyncingDb, setIsSyncingDb] = useState(false)
  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem('wavelength_library_view') || 'grid'
    } catch {
      return 'grid'
    }
  })

  const refreshDbStats = useCallback(async () => {
    try {
      const [idb, laragon] = await Promise.all([getDatabaseStats(), getLaragonStats()])
      setDbStats(idb)
      setLaragonStats(laragon)
    } catch {}
  }, [])

  useEffect(() => {
    refreshDbStats()
  }, [refreshDbStats, library.length, savedPlaylists.length])

  const activePlaylist = savedPlaylists.find((p) => p.id === activeCategoryFilter)

  const filtered = useMemo(() => {
    let list = library

    if (activeCategoryFilter === 'offline') {
      list = list.filter((t) => t.isOfflineReady || t.isUploaded || t.src || t.blob)
    } else if (activeCategoryFilter === 'bollywood') {
      list = list.filter((t) => t.category === 'Bollywood')
    } else if (activeCategoryFilter === 'hollywood') {
      list = list.filter((t) => t.category === 'Hollywood')
    } else if (activePlaylist && activePlaylist.tracks) {
      const playlistTrackIds = new Set(activePlaylist.tracks.map((t) => t.id))
      list = list.filter((t) => playlistTrackIds.has(t.id))
    }

    const q = searchQuery.trim().toLowerCase()
    if (!q) return list

    // O(1) string search using pre-computed _searchToken instead of 4x lowercase conversions
    return list.filter((t) => {
      if (t._searchToken) return t._searchToken.includes(q)
      return (
        t.title?.toLowerCase().includes(q) ||
        t.artist?.toLowerCase().includes(q) ||
        t.album?.toLowerCase().includes(q) ||
        t.genre?.toLowerCase().includes(q)
      )
    })
  }, [library, searchQuery, activeCategoryFilter, activePlaylist])

  // Single-pass bucket aggregation: O(N) single loop instead of 3x full array filters
  const counts = useMemo(() => {
    let offline = 0
    let bollywood = 0
    let hollywood = 0
    let video = 0

    for (let i = 0; i < library.length; i++) {
      const t = library[i]
      if (t.isOfflineReady || t.isUploaded || t.src || t.blob) offline++
      if (t.category === 'Bollywood') bollywood++
      if (t.category === 'Hollywood') hollywood++
      if (t.isVideoStream) video++
    }

    return { offline, bollywood, hollywood, video }
  }, [library])

  const sortedTableRows = useMemo(() => {
    if (sortBy.key === 'index') return filtered
    const copy = [...filtered]
    const dir = sortBy.dir === 'asc' ? 1 : -1
    copy.sort((a, b) => {
      if (sortBy.key === 'duration') {
        return ((a.duration || 0) - (b.duration || 0)) * dir
      }
      const va =
        sortBy.key === 'source'
          ? getTrackSource(a)
          : String(a[sortBy.key] || '')
      const vb =
        sortBy.key === 'source'
          ? getTrackSource(b)
          : String(b[sortBy.key] || '')
      return va.localeCompare(vb) * dir
    })
    return copy
  }, [filtered, sortBy])

  const handleSort = (key) => {
    setSortBy((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    )
  }

  const handleSyncAllToDb = async () => {
    setIsSyncingDb(true)
    haptics.impact()
    try {
      const cleanRecords = filtered.map(({ blobUrl, ...rest }) => rest)
      await Promise.all([
        saveYouTubeTracks(cleanRecords),
        syncTracksToLaragon(cleanRecords),
      ])
      await refreshDbStats()
    } finally {
      setIsSyncingDb(false)
    }
  }

  const handleToggleView = (mode) => {
    haptics.impact()
    setViewMode(mode)
    try {
      localStorage.setItem('wavelength_library_view', mode)
    } catch {}
  }

  return (
    <div className="library-page">
      {/* Header bar */}
      <div className="library-header">
        <div className="library-header-main">
          <h1 className="library-title">Library</h1>
          <div className="library-meta-row">
            <p className="library-subtitle">
              {library.length} tracks
              {savedPlaylists.length > 0 &&
                ` • ${savedPlaylists.length} saved playlist${savedPlaylists.length > 1 ? 's' : ''}`}
            </p>
            {onOpenYouTubeModal && (
              <button
                className="library-yt-btn"
                onClick={onOpenYouTubeModal}
                type="button"
                title="Import songs or playlists from YouTube"
              >
                <Youtube size={15} className="yt-icon-inline" />
                <span>Import YouTube Playlist</span>
              </button>
            )}
          </div>
        </div>

        <div className="library-controls-right">
          <div className="library-search-area">
            <SearchBar />
          </div>

          {/* Grid vs List View Toggle */}
          <div className="library-view-toggle-wrap">
            <button
              className={`lib-view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => handleToggleView('grid')}
              title="Switch to Grid View"
              aria-label="Grid View"
            >
              <LayoutGrid size={15} />
              <span className="view-toggle-text">Grid</span>
            </button>
            <button
              className={`lib-view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => handleToggleView('list')}
              title="Switch to List View"
              aria-label="List View"
            >
              <List size={15} />
              <span className="view-toggle-text">List</span>
            </button>
            <button
              className={`lib-view-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => handleToggleView('table')}
              title="Switch to Database Table View"
              aria-label="Table View"
            >
              <Table2 size={15} />
              <span className="view-toggle-text">Table</span>
            </button>
          </div>
        </div>
      </div>

      {/* Category & Playlist Filter Chips */}
      <div className="library-playlist-chips-row">
        <button
          className={`lib-playlist-chip ${activeCategoryFilter === 'all' ? 'active' : ''}`}
          onClick={() => {
            haptics.impact()
            setActiveCategoryFilter('all')
          }}
        >
          All Hits ({library.length})
        </button>
        {counts.offline > 0 && (
          <button
            className={`lib-playlist-chip lib-offline-chip ${activeCategoryFilter === 'offline' ? 'active' : ''}`}
            onClick={() => {
              haptics.impact()
              setActiveCategoryFilter('offline')
            }}
          >
            ⚡ Offline Ready ({counts.offline})
          </button>
        )}
        {counts.bollywood > 0 && (
          <button
            className={`lib-playlist-chip ${activeCategoryFilter === 'bollywood' ? 'active' : ''}`}
            onClick={() => {
              haptics.impact()
              setActiveCategoryFilter('bollywood')
            }}
          >
            Bollywood ({counts.bollywood})
          </button>
        )}
        {counts.hollywood > 0 && (
          <button
            className={`lib-playlist-chip ${activeCategoryFilter === 'hollywood' ? 'active' : ''}`}
            onClick={() => {
              haptics.impact()
              setActiveCategoryFilter('hollywood')
            }}
          >
            Hollywood ({counts.hollywood})
          </button>
        )}
        {savedPlaylists.map((pl) => (
          <button
            key={pl.id}
            className={`lib-playlist-chip ${activeCategoryFilter === pl.id ? 'active' : ''}`}
            onClick={() => {
              haptics.impact()
              setActiveCategoryFilter(activeCategoryFilter === pl.id ? 'all' : pl.id)
            }}
          >
            <Youtube size={12} className="yt-icon-red" />
            <span>{pl.title}</span>
            <span className="chip-count">
              ({pl.trackCount || pl.tracks?.length || 0})
            </span>
          </button>
        ))}
        {activePlaylist && (
          <button
            className="lib-playlist-playall-btn"
            onClick={() => {
              haptics.impact()
              playPlaylist(activePlaylist)
            }}
            title="Play all tracks in this playlist"
          >
            <Play size={12} fill="currentColor" />
            <span>Play Playlist</span>
          </button>
        )}
      </div>

      {/* Main Content: Grid View or List View */}
      {filtered.length === 0 ? (
        <div className="library-empty">
          <Disc3 size={42} className="empty-icon text-cyan" />
          <h2>No matching tracks found</h2>
          <p style={{ color: 'var(--text-tertiary)', fontSize: 14 }}>
            Nothing matches “{searchQuery}.” Try a different search term or category.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        /* Dynamic Album Card Grid View */
        <div className="library-cards-grid">
          {filtered.map((track, i) => {
            const isThisPlaying = isPlaying && currentId === track.id
            return (
              <div
                key={track.id}
                className={`lib-grid-card ${isThisPlaying ? 'is-playing-card' : ''}`}
                onClick={() => {
                  haptics.impact()
                  if (isThisPlaying) toggle()
                  else play(track.id)
                }}
              >
                <div className="lib-grid-art-wrap">
                  <AlbumArt
                    hue={track.hue || 260}
                    thumbnail={track.thumbnail || track.cover}
                    title={track.title}
                    artist={track.artist}
                    className="lib-grid-art"
                  />

                  {/* Play Overlay */}
                  <div className="lib-grid-overlay">
                    <button
                      className="lib-grid-play-icon"
                      aria-label={isThisPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                    >
                      {isThisPlaying ? (
                        <Pause size={22} fill="#000" />
                      ) : (
                        <Play size={22} fill="#000" />
                      )}
                    </button>
                  </div>

                  {/* Playing Equalizer */}
                  {isThisPlaying && (
                    <div className="card-live-eq">
                      <span className="eq-bar-s" />
                      <span className="eq-bar-s" />
                      <span className="eq-bar-s" />
                    </div>
                  )}

                  {/* Top Badges */}
                  <div className="lib-grid-top-badges">
                    {track.isOfflineReady && (
                      <span className="lib-grid-badge badge-offline" title="Offline ready">
                        ⚡ OFFLINE
                      </span>
                    )}
                    {track.isVideoStream && (
                      <span className="lib-grid-badge badge-video" title="Live Video Broadcast">
                        📺 LIVE
                      </span>
                    )}
                  </div>
                </div>

                <div className="lib-grid-info">
                  <div className="lib-grid-title" title={track.title}>
                    {track.title}
                  </div>
                  <div className="lib-grid-artist" title={track.artist}>
                    {track.isLive ? 'Live Radio' : track.artist}
                  </div>

                  <div className="lib-grid-meta-row">
                    <span className="lib-grid-genre">{track.genre || track.category}</span>
                    <span className="lib-grid-duration">
                      {track.formattedDuration || '3:20'}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : viewMode === 'table' ? (
        /* DB-Connected Full Data Table View */
        <div className="lib-table-section">
          <div className="lib-db-status-bar">
            <div className="lib-db-status-left">
              <span className={`lib-db-pill ${dbStats.connected ? 'connected' : ''}`}>
                <Database size={13} />
                <span>
                  {dbStats.connected
                    ? `IndexedDB: ${dbStats.dbName} v${dbStats.version}`
                    : 'IndexedDB Unavailable'}
                </span>
              </span>
              <span
                className={`lib-db-pill ${laragonStats.connected ? 'connected' : ''}`}
                title="Start Laragon Apache + MySQL with C:\laragon\www\wavelength-api\index.php"
              >
                <Database size={13} />
                <span>
                  {laragonStats.connected
                    ? `Laragon MySQL: ${laragonStats.tracksCount} synced`
                    : 'Laragon MySQL: Offline'}
                </span>
              </span>
              <span className="lib-db-metric">
                <strong>{dbStats.tracksCount}</strong> Tracks in DB
              </span>
              <span className="lib-db-metric">
                <strong>{dbStats.playlistsCount}</strong> Playlists
              </span>
              <span className="lib-db-metric">
                <strong>{dbStats.usersCount}</strong> Users
              </span>
              <span className="lib-db-metric">
                <strong>{likedSet.size}</strong> Favorites
              </span>
            </div>
            <div className="lib-db-status-actions">
              <button
                className="lib-db-action-btn"
                onClick={handleSyncAllToDb}
                disabled={isSyncingDb || filtered.length === 0}
                title="Sync visible tracks into IndexedDB"
              >
                <HardDriveDownload size={14} />
                <span>{isSyncingDb ? 'Syncing...' : 'Sync Visible to DB'}</span>
              </button>
              <button
                className="lib-db-action-btn secondary"
                onClick={refreshDbStats}
                title="Refresh IndexedDB stats"
                aria-label="Refresh DB"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          <div className="lib-table-scroll">
            <table className="lib-data-table">
              <thead>
                <tr>
                  <th onClick={() => handleSort('index')}>#</th>
                  <th onClick={() => handleSort('title')}>
                    <span className="th-sort">Track <ArrowUpDown size={12} /></span>
                  </th>
                  <th onClick={() => handleSort('album')}>
                    <span className="th-sort">Album <ArrowUpDown size={12} /></span>
                  </th>
                  <th onClick={() => handleSort('genre')}>
                    <span className="th-sort">Genre <ArrowUpDown size={12} /></span>
                  </th>
                  <th onClick={() => handleSort('source')}>
                    <span className="th-sort">Source <ArrowUpDown size={12} /></span>
                  </th>
                  <th>DB Status</th>
                  <th onClick={() => handleSort('duration')}>
                    <span className="th-sort">Duration <ArrowUpDown size={12} /></span>
                  </th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedTableRows.map((track, idx) => {
                  const isThisPlaying = isPlaying && currentId === track.id
                  const inIdb = dbStats.dbTrackIds.has(track.id)
                  const inLaragon = laragonStats.dbTrackIds.has(track.id)
                  const inDb = inIdb || inLaragon
                  const isFav = likedSet.has(track.id)
                  const source = getTrackSource(track)

                  return (
                    <tr
                      key={track.id}
                      className={`lib-table-row ${isThisPlaying ? 'active' : ''}`}
                      onClick={() => {
                        haptics.impact()
                        if (isThisPlaying) toggle()
                        else play(track.id)
                      }}
                    >
                      <td className="td-index">
                        {isThisPlaying ? (
                          <span className="table-live-dot" title="Playing" />
                        ) : (
                          idx + 1
                        )}
                      </td>
                      <td className="td-track">
                        <div className="td-track-cell">
                          <AlbumArt
                            hue={track.hue || 260}
                            thumbnail={track.thumbnail || track.cover}
                            size={38}
                            rounded={8}
                            spinning={false}
                          />
                          <div className="td-track-text">
                            <span className="td-track-title">{track.title}</span>
                            <span className="td-track-artist">
                              {track.artist} • <code>{track.id}</code>
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="td-muted">{track.album || '—'}</td>
                      <td>
                        <span className="lib-table-badge">{track.genre || track.category || 'Music'}</span>
                      </td>
                      <td>
                        <span className="lib-table-badge source">{source}</span>
                      </td>
                      <td>
                        <span className={`lib-table-badge ${inDb ? 'db-saved' : 'db-catalog'}`}>
                          {inLaragon && inIdb
                            ? '● MySQL + IDB'
                            : inLaragon
                            ? '● Laragon MySQL'
                            : inIdb
                            ? '● IndexedDB'
                            : 'Catalog'}
                        </span>
                      </td>
                      <td className="td-mono">
                        {track.isLive ? 'LIVE' : track.formattedDuration || '0:00'}
                      </td>
                      <td className="td-actions" onClick={(e) => e.stopPropagation()}>
                        <button
                          className="table-action-btn"
                          onClick={() => (isThisPlaying ? toggle() : play(track.id))}
                          title={isThisPlaying ? 'Pause' : 'Play'}
                          aria-label={isThisPlaying ? 'Pause' : 'Play'}
                        >
                          {isThisPlaying ? <Pause size={14} /> : <Play size={14} />}
                        </button>
                        <button
                          className={`table-action-btn ${isFav ? 'liked' : ''}`}
                          onClick={() => toggleLike(track.id)}
                          title={isFav ? 'Remove Favorite' : 'Add Favorite'}
                          aria-label="Toggle Favorite"
                        >
                          <Heart
                            size={14}
                            fill={isFav ? 'var(--accent)' : 'none'}
                            color={isFav ? 'var(--accent)' : 'currentColor'}
                          />
                        </button>
                        {inDb ? (
                          <button
                            className="table-action-btn danger"
                            onClick={async () => {
                              await deleteTrack(track.id)
                              await refreshDbStats()
                            }}
                            title="Remove from IndexedDB"
                            aria-label="Remove from IndexedDB"
                          >
                            <Trash2 size={14} />
                          </button>
                        ) : (
                          <button
                            className="table-action-btn"
                            onClick={async () => {
                              await saveTrackToDb(track)
                              await refreshDbStats()
                            }}
                            title="Save to IndexedDB"
                            aria-label="Save to IndexedDB"
                          >
                            <HardDriveDownload size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Classic List View */
        <div className="library-panel">
          <div className="track-list-header">
            <div className="col-index">#</div>
            <div className="col-title">Title</div>
            <div className="col-album">Album</div>
            <div className="col-duration">
              <Clock size={14} />
            </div>
          </div>

          <div className="track-list">
            {filtered.map((track, i) => (
              <TrackRow key={track.id} track={track} index={i + 1} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
