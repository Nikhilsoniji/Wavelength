// scratch/test-all-phases.js
// Comprehensive end-to-end test suite across all 7 Wavelength code phases.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')

// Minimal localStorage polyfill for Node testing so persistence logic runs end-to-end
const memoryStorage = new Map()
globalThis.localStorage = {
  getItem: (k) => (memoryStorage.has(k) ? memoryStorage.get(k) : null),
  setItem: (k, v) => memoryStorage.set(k, String(v)),
  removeItem: (k) => memoryStorage.delete(k),
  clear: () => memoryStorage.clear(),
}

let passed = 0
let failed = 0

async function runTest(phase, name, fn) {
  try {
    await fn()
    passed++
    console.log(`✅ [${phase}] ${name}`)
  } catch (err) {
    failed++
    console.error(`❌ [${phase}] ${name}: ${err.message}`)
  }
}

console.log('='.repeat(72))
console.log('🧪 WAVELENGTH FULL-SUITE PHASE TESTS (PHASES 1–7)')
console.log('='.repeat(72))

// ---------------------------------------------------------------------------
// PHASE 1: DATA, METADATA & LYRICS PARSER
// ---------------------------------------------------------------------------
const { tracks, videoStreams, getFormattedDuration, enrichTrackMetadata } = await import(
  '../src/data/tracks.js'
)
const { parseLRC, getActiveLineIndex, formatLyricTime } = await import(
  '../src/utils/lyricsParser.js'
)
const { getSynchronousLyrics } = await import('../src/data/lyrics.js')

await runTest('Phase 1: Data & Lyrics', 'Tracks & videoStreams have unique IDs and valid metadata', () => {
  assert.ok(tracks.length > 0)
  assert.ok(videoStreams.length > 0)
  const ids = new Set()
  for (const t of tracks) {
    assert.ok(t.id && typeof t.id === 'string')
    assert.ok(!ids.has(t.id), `Duplicate track id: ${t.id}`)
    ids.add(t.id)
    assert.ok(t.title && t.artist && t.album && t.genre)
    assert.equal(typeof t.duration, 'number')
  }
})

await runTest('Phase 1: Data & Lyrics', 'enrichTrackMetadata & getFormattedDuration compute expected tokens', () => {
  assert.equal(getFormattedDuration(0), '0:00')
  assert.equal(getFormattedDuration(125), '2:05')
  const enriched = enrichTrackMetadata(tracks[0])
  assert.equal(typeof enriched.formattedDuration, 'string')
  assert.ok(enriched._searchToken.includes(enriched.title.toLowerCase()))
})

await runTest('Phase 1: Data & Lyrics', 'parseLRC handles multi-timestamps, metadata tags, and sorting', () => {
  const sample = `[ar:Artist]\n[ti:Song]\n[00:10.50][00:30.00]Chorus line\n[00:05.00]Intro line`
  const parsed = parseLRC(sample)
  assert.equal(parsed.length, 3)
  assert.equal(parsed[0].text, 'Intro line')
  assert.equal(parsed[0].time, 5)
  assert.equal(parsed[1].time, 10.5)
  assert.equal(parsed[2].time, 30)
  assert.ok(parsed[0].endTime === 10.5)
})

await runTest('Phase 1: Data & Lyrics', 'getActiveLineIndex binary search handles all boundary cases', () => {
  const lines = [{ time: 5 }, { time: 12 }, { time: 20 }]
  assert.equal(getActiveLineIndex([], 10), -1)
  assert.equal(getActiveLineIndex(lines, 2), -1)
  assert.equal(getActiveLineIndex(lines, 5), 0)
  assert.equal(getActiveLineIndex(lines, 15), 1)
  assert.equal(getActiveLineIndex(lines, 99), 2)
  assert.equal(formatLyricTime(65), '1:05')
})

await runTest('Phase 1: Data & Lyrics', 'getSynchronousLyrics returns lines for any track', () => {
  const lines = getSynchronousLyrics(tracks[0])
  assert.ok(Array.isArray(lines) && lines.length > 0)
})

// ---------------------------------------------------------------------------
// PHASE 2: STORE STATE, PERSISTENCE, MODES & O(1) COMPLEXITY
// ---------------------------------------------------------------------------
const { usePlayerStore, LISTENING_MODES } = await import('../src/store/usePlayerStore.js')

await runTest('Phase 2: Store & State', 'O(1) tracksById, queueIndexMap, and likedSet initialize cleanly', () => {
  const s = usePlayerStore.getState()
  assert.equal(s.tracksById.size, s.library.length)
  assert.equal(s.queueIndexMap.size, s.queue.length)
  assert.ok(s.likedSet instanceof Set)
})

await runTest('Phase 2: Store & State', 'toggleLike updates likedIds, likedSet (O(1)), and localStorage', () => {
  const id = usePlayerStore.getState().library[0].id
  usePlayerStore.getState().toggleLike(id)
  let s = usePlayerStore.getState()
  assert.equal(s.isLiked(id), true)
  assert.equal(s.likedSet.has(id), true)
  assert.ok(JSON.parse(localStorage.getItem('wavelength_liked_tracks')).includes(id))

  usePlayerStore.getState().toggleLike(id)
  s = usePlayerStore.getState()
  assert.equal(s.isLiked(id), false)
  assert.equal(s.likedSet.has(id), false)
})

await runTest('Phase 2: Store & State', 'applyListeningMode updates EQ, speed, and persists audio prefs', () => {
  assert.ok(LISTENING_MODES.length >= 6)
  usePlayerStore.getState().applyListeningMode('nightcore')
  let s = usePlayerStore.getState()
  assert.equal(s.playbackSpeed, 1.25)
  assert.equal(s.eqPreset, 'edm')
  const saved = JSON.parse(localStorage.getItem('wavelength_audio_prefs'))
  assert.equal(saved.playbackSpeed, 1.25)
  assert.equal(saved.eqPreset, 'edm')

  usePlayerStore.getState().applyListeningMode('studio')
  s = usePlayerStore.getState()
  assert.equal(s.playbackSpeed, 1.0)
  assert.equal(s.eqPreset, 'flat')
})

await runTest('Phase 2: Store & State', 'EQ bands and playback speed clamp to safe audio bounds', () => {
  usePlayerStore.getState().setEqBand(0, 99)
  assert.equal(usePlayerStore.getState().eqBands[0], 12)
  assert.equal(usePlayerStore.getState().eqPreset, 'custom')

  usePlayerStore.getState().setEqBand(0, -99)
  assert.equal(usePlayerStore.getState().eqBands[0], -12)

  usePlayerStore.getState().setPlaybackSpeed(5.0)
  assert.equal(usePlayerStore.getState().playbackSpeed, 2.0)
  usePlayerStore.getState().setPlaybackSpeed(0.1)
  assert.equal(usePlayerStore.getState().playbackSpeed, 0.5)

  usePlayerStore.getState().resetEq()
  usePlayerStore.getState().setPlaybackSpeed(1.0)
})

await runTest('Phase 2: Store & State', 'Sleep timer supports minutes, endOfTrack, and clearSleepTimer', () => {
  usePlayerStore.getState().setSleepTimer(15)
  let s = usePlayerStore.getState()
  assert.equal(s.sleepTimerMinutes, 15)
  assert.ok(s.sleepTimerEndsAt > Date.now())

  usePlayerStore.getState().setSleepTimer('endOfTrack')
  s = usePlayerStore.getState()
  assert.equal(s.sleepTimerMinutes, 'endOfTrack')
  assert.equal(s.sleepTimerEndsAt, null)

  usePlayerStore.getState().clearSleepTimer()
  s = usePlayerStore.getState()
  assert.equal(s.sleepTimerMinutes, null)
})

await runTest('Phase 2: Store & State', 'Queue navigation (next, prev, shuffle, removeFromQueue) stays consistent', () => {
  const s0 = usePlayerStore.getState()
  const firstId = s0.queue[0]
  const secondId = s0.queue[1]
  usePlayerStore.getState().play(firstId)
  usePlayerStore.getState().next()
  assert.equal(usePlayerStore.getState().currentId, secondId)

  // When currentTime <= 3, prev() goes back to firstId
  usePlayerStore.getState().setTime(1)
  usePlayerStore.getState().prev()
  assert.equal(usePlayerStore.getState().currentId, firstId)

  // Shuffle next() never picks currentId when queue.length > 1
  if (!usePlayerStore.getState().shuffle) usePlayerStore.getState().toggleShuffle()
  usePlayerStore.getState().next()
  assert.notEqual(usePlayerStore.getState().currentId, firstId)
  usePlayerStore.getState().toggleShuffle()

  // Restore first track
  usePlayerStore.getState().play(firstId)
  usePlayerStore.getState().pause()
})

await runTest('Phase 2: Store & State', 'Smart Crossfade & Play History persist and clear cleanly', () => {
  usePlayerStore.getState().setCrossfadeSeconds(5)
  assert.equal(usePlayerStore.getState().crossfadeSeconds, 5)
  usePlayerStore.getState().setCrossfadeSeconds(0)

  const id = usePlayerStore.getState().library[0].id
  usePlayerStore.getState().recordPlay(id)
  assert.ok(usePlayerStore.getState().historyIds.includes(id))
  assert.ok(usePlayerStore.getState().totalPlays >= 1)
  usePlayerStore.getState().clearHistory()
  assert.equal(usePlayerStore.getState().historyIds.length, 0)
  assert.equal(usePlayerStore.getState().totalPlays, 0)
})

// ---------------------------------------------------------------------------
// PHASE 3: AUDIO VISUALIZER, YOUTUBE PLAYER & ENGINE CONTRACTS
// ---------------------------------------------------------------------------
const { audioVisualizer, EQ_FREQUENCIES } = await import('../src/utils/audioVisualizer.js')
const { youtubePlayer } = await import('../src/utils/youtubePlayer.js')

await runTest('Phase 3: Audio & Video', 'EQ_FREQUENCIES has 10 bands and audioVisualizer computes normalized bars', () => {
  assert.equal(EQ_FREQUENCIES.length, 10)
  audioVisualizer.setEqGains([3, 2, 1, 0, 0, 0, 1, 2, 3, 4])
  assert.equal(audioVisualizer.currentGains[0], 3)
  const spec = audioVisualizer.getFrequencyData(32, true, 12.5, true)
  assert.equal(spec.bars.length, 32)
  assert.equal(spec.peaks.length, 32)
  assert.ok(spec.bars.every((v) => v >= 0 && v <= 1))
})

await runTest('Phase 3: Audio & Video', 'youtubePlayer methods execute safely in headless environment', () => {
  youtubePlayer.setVolume(0.75)
  youtubePlayer.setMuted(false)
  youtubePlayer.setPlaybackRate(1.15)
  assert.equal(youtubePlayer.getCurrentTime(), 0)
  assert.equal(youtubePlayer.getDuration(), 0)
})

await runTest('Phase 3: Audio & Video', 'useAudioEngine fixes MediaSession previoustrack and sleep timer volume restore', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src', 'hooks', 'useAudioEngine.js'), 'utf8')
  assert.ok(code.includes("setActionHandler('previoustrack', handlePrev)"))
  assert.ok(!code.includes("setActionHandler('previoustrack', handleNext)"))
  assert.ok(code.includes('if (!sleepTimerEndsAt)'))
  assert.ok(code.includes('audioRef.current.volume = effectiveVolume'))
})

// ---------------------------------------------------------------------------
// PHASE 4: AUTHENTICATION & LOCAL CRYPTO
// ---------------------------------------------------------------------------
const { hashPassword } = await import('../src/utils/auth.js')

await runTest('Phase 4: Auth & DB', 'hashPassword produces deterministic 64-char SHA-256 hex digest', async () => {
  assert.equal(await hashPassword(''), '')
  const h1 = await hashPassword('wavelength-secret')
  const h2 = await hashPassword('wavelength-secret')
  const h3 = await hashPassword('different-secret')
  assert.equal(h1.length, 64)
  assert.equal(h1, h2)
  assert.notEqual(h1, h3)
})

// ---------------------------------------------------------------------------
// PHASE 5: RADIO SEEDS & SERVICE WORKER OFFLINE FALLBACK
// ---------------------------------------------------------------------------
const { radioSeeds } = await import('../src/data/radioSeeds.js')

await runTest('Phase 5: Radio & PWA', 'radioSeeds are valid and sw.js has proper offline fallbacks', () => {
  assert.ok(Array.isArray(radioSeeds) && radioSeeds.length > 0)
  for (const r of radioSeeds) {
    assert.ok(r.id && r.title && r.src && r.isLive)
  }
  const sw = fs.readFileSync(path.join(ROOT, 'Public', 'sw.js'), 'utf8')
  assert.ok(sw.includes("caches.match('/index.html').then((res) => res || caches.match('/'))"))
  assert.ok(sw.includes("url.pathname.startsWith('/audio/') || url.pathname.endsWith('.wav')"))
})

// ---------------------------------------------------------------------------
// PHASE 6: COMPONENTS, HOOKS ORDER & IMPORT INTEGRITY
// ---------------------------------------------------------------------------
await runTest('Phase 6: Components & Hooks', 'App.jsx declares recentTracks useMemo before early returns', () => {
  const appCode = fs.readFileSync(path.join(ROOT, 'src', 'App.jsx'), 'utf8')
  const memoPos = appCode.indexOf('const recentTracks = useMemo')
  const landingPos = appCode.indexOf("if (flowStep === 'landing')")
  assert.ok(memoPos !== -1 && landingPos !== -1 && memoPos < landingPos)
})

await runTest('Phase 6: Components & Hooks', 'VideoStreamPlayer resets youtube mode on non-YouTube tracks', () => {
  const vspCode = fs.readFileSync(path.join(ROOT, 'src', 'components', 'VideoStreamPlayer.jsx'), 'utf8')
  assert.ok(vspCode.includes("if (!isVideoMode || !track?.isYouTube) return youtubePlayer.setVideoMode('audio')"))
})

await runTest('Phase 6: Components & Hooks', 'Zero unused imports across all src JS/JSX files', () => {
  function walk(d) {
    let r = []
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f)
      if (fs.statSync(p).isDirectory()) r = r.concat(walk(p))
      else if (/\.(js|jsx)$/.test(f)) r.push(p)
    }
    return r
  }
  const files = walk(path.join(ROOT, 'src'))
  for (const f of files) {
    const c = fs.readFileSync(f, 'utf8')
    const re = /import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g
    let m
    while ((m = re.exec(c)) !== null) {
      const specs = m[1]
        .split(',')
        .map((s) => s.trim().split(/\s+as\s+/).pop().trim())
        .filter(Boolean)
      const rest = c.replace(m[0], '')
      for (const sp of specs) {
        assert.ok(new RegExp('\\b' + sp + '\\b').test(rest), `Unused import ${sp} in ${f}`)
      }
    }
  }
})

// ---------------------------------------------------------------------------
// PHASE 7: BUILD, CONFIG & CAPACITOR / EXPO MOBILE
// ---------------------------------------------------------------------------
await runTest('Phase 7: Config & Mobile', 'Vite, Vercel, Capacitor, and Expo configs are valid', () => {
  const viteCfg = fs.readFileSync(path.join(ROOT, 'vite.config.js'), 'utf8')
  assert.ok(viteCfg.includes("publicDir: 'Public'"))
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'))
  assert.equal(vercelCfg.outputDirectory, 'dist')
  const capCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'capacitor.config.json'), 'utf8'))
  assert.equal(capCfg.webDir, 'dist')
  const expoCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'mobile', 'app.json'), 'utf8'))
  assert.equal(expoCfg.expo.name, 'Wavelength')
})

// ---------------------------------------------------------------------------
// PHASE 8: UNIFIED DATA TYPES & SCHEMA VALIDATION
// ---------------------------------------------------------------------------
const { DATA_TYPES, isValidTrack, isValidPlaylist, isValidAudioPrefs } = await import(
  '../src/data/types.js'
)

await runTest('Phase 8: Data Types', 'Unified types schema validates tracks, playlists, and audio prefs', () => {
  assert.equal(DATA_TYPES.EqBandCount, 10)
  assert.equal(isValidTrack(tracks[0]), true)
  assert.equal(isValidTrack(null), false)
  assert.equal(isValidPlaylist({ id: 'pl-1', title: 'Test', tracks: [tracks[0]] }), true)
  const s = usePlayerStore.getState()
  assert.equal(
    isValidAudioPrefs({
      volume: s.volume,
      shuffle: s.shuffle,
      repeat: s.repeat,
      playbackSpeed: s.playbackSpeed,
      eqPreset: s.eqPreset,
      eqBands: s.eqBands,
    }),
    true
  )
})

console.log('='.repeat(72))
console.log(`ALL-PHASES TEST SUMMARY: ${passed} PASSED | ${failed} FAILED`)
console.log('='.repeat(72))

if (failed > 0) process.exit(1)
