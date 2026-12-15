// scratch/diagnose-all.js
// Complete project diagnostic suite for Wavelength (Web, Mobile, Audio, Video, Store, Lyrics, Visualizer, Assets)

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')

const results = {
  passed: 0,
  failed: 0,
  warnings: 0,
  details: []
}

function test(category, name, fn) {
  try {
    const outcome = fn()
    if (outcome === false) {
      results.failed++
      results.details.push({ status: 'FAIL', category, name, error: 'Condition returned false' })
      console.log(`❌ [${category}] ${name}`)
    } else {
      results.passed++
      results.details.push({ status: 'PASS', category, name })
      console.log(`✅ [${category}] ${name}`)
    }
  } catch (err) {
    results.failed++
    results.details.push({ status: 'FAIL', category, name, error: err.message })
    console.log(`❌ [${category}] ${name}: ${err.message}`)
  }
}

function warn(category, name, message) {
  results.warnings++
  results.details.push({ status: 'WARN', category, name, error: message })
  console.log(`⚠️  [${category}] ${name}: ${message}`)
}

console.log('='.repeat(70))
console.log('🔍 RUNNING COMPREHENSIVE WAVELENGTH PROJECT DIAGNOSTIC')
console.log('='.repeat(70))

// -------------------------------------------------------------
// 1. DATA INTEGRITY DIAGNOSTIC
// -------------------------------------------------------------
import { tracks, videoStreams, getFormattedDuration, enrichTrackMetadata } from '../src/data/tracks.js'

test('Data Integrity', 'Tracks array is non-empty', () => {
  return Array.isArray(tracks) && tracks.length > 0
})

test('Data Integrity', 'All track IDs are unique and non-empty strings', () => {
  const ids = new Set()
  for (const t of tracks) {
    if (!t.id || typeof t.id !== 'string') return false
    if (ids.has(t.id)) return false
    ids.add(t.id)
  }
  return true
})

test('Data Integrity', 'Every track has required metadata fields', () => {
  for (const t of tracks) {
    if (!t.title || !t.artist || !t.album || !t.genre) return false
    if (typeof t.duration !== 'number') return false
  }
  return true
})

test('Data Integrity', 'enrichTrackMetadata pre-computes formattedDuration and _searchToken', () => {
  const sample = enrichTrackMetadata(tracks[0])
  return (
    typeof sample.formattedDuration === 'string' &&
    typeof sample._searchToken === 'string' &&
    sample._searchToken.includes(sample.title.toLowerCase())
  )
})

test('Data Integrity', 'Live Video Streams are configured properly', () => {
  if (!Array.isArray(videoStreams) || videoStreams.length === 0) return false
  for (const s of videoStreams) {
    if (!s.id || !s.youtubeId || !s.title || !s.artist) return false
    if (!s.isVideoStream || !s.isLive) return false
  }
  return true
})

test('Data Integrity', 'Offline Master track exists in tracks library', () => {
  const offlineTrack = tracks.find(t => t.id === 'offline-master-1')
  return !!offlineTrack && offlineTrack.isOfflineReady === true && !!offlineTrack.src
})

// -------------------------------------------------------------
// 2. STORE CONTRACTS & COMPLEXITY DIAGNOSTIC
// -------------------------------------------------------------
import { usePlayerStore } from '../src/store/usePlayerStore.js'

test('Store Diagnostic', 'Store initializes with required fields', () => {
  const s = usePlayerStore.getState()
  return (
    Array.isArray(s.library) &&
    s.tracksById instanceof Map &&
    Array.isArray(s.queue) &&
    s.queueIndexMap instanceof Map &&
    typeof s.isPlaying === 'boolean' &&
    typeof s.currentTime === 'number' &&
    typeof s.volume === 'number'
  )
})

test('Store Diagnostic', 'O(1) tracksById Map is synced with library', () => {
  const s = usePlayerStore.getState()
  if (s.tracksById.size !== s.library.length) return false
  for (const t of s.library) {
    if (s.tracksById.get(t.id) !== t) return false
  }
  return true
})

test('Store Diagnostic', 'O(1) queueIndexMap is synced with queue', () => {
  const s = usePlayerStore.getState()
  if (s.queueIndexMap.size !== s.queue.length) return false
  for (let i = 0; i < s.queue.length; i++) {
    if (s.queueIndexMap.get(s.queue[i]) !== i) return false
  }
  return true
})

test('Store Diagnostic', 'Video streaming state & actions exist in store', () => {
  const s = usePlayerStore.getState()
  return (
    typeof s.isVideoMode === 'boolean' &&
    typeof s.videoDisplayMode === 'string' &&
    typeof s.setVideoDisplayMode === 'function' &&
    typeof s.toggleVideoMode === 'function' &&
    typeof s.playVideoStream === 'function'
  )
})

test('Store Diagnostic', 'Offline simulator & warnings supported in store', () => {
  const s = usePlayerStore.getState()
  return (
    typeof s.isOnline === 'boolean' &&
    typeof s.isOfflineSimulated === 'boolean' &&
    typeof s.toggleOfflineSimulation === 'function'
  )
})

test('Store Diagnostic', 'Synchronized lyrics state & actions exist in store', () => {
  const s = usePlayerStore.getState()
  return (
    typeof s.isLyricsOpen === 'boolean' &&
    typeof s.setIsLyricsOpen === 'function' &&
    typeof s.toggleLyrics === 'function'
  )
})

// -------------------------------------------------------------
// 3. SYNCHRONIZED LYRICS & 3D VISUALIZER DIAGNOSTIC
// -------------------------------------------------------------
import { parseLRC } from '../src/utils/lyricsParser.js'
import { getSynchronousLyrics } from '../src/data/lyrics.js'

test('Lyrics Diagnostic', 'parseLRC parses standard timestamped LRC lines accurately', () => {
  const sampleLRC = `[00:15.50]Mujhko itna bataye koi\n[00:20.10]Kaise tujhse dil na lagaye koi`
  const parsed = parseLRC(sampleLRC)
  return (
    Array.isArray(parsed) &&
    parsed.length === 2 &&
    parsed[0].time === 15.5 &&
    parsed[0].text === 'Mujhko itna bataye koi' &&
    parsed[1].time === 20.1
  )
})

test('Lyrics Diagnostic', 'getSynchronousLyrics returns curated or rhythmic fallback lines', () => {
  const sampleTrack = tracks[0]
  const lyrics = getSynchronousLyrics(sampleTrack)
  return Array.isArray(lyrics) && lyrics.length > 0 && typeof lyrics[0].text === 'string'
})


test('Visualizer Diagnostic', 'audioVisualizer engine computes frequency bars and peaks', async () => {
  const { audioVisualizer } = await import('../src/utils/audioVisualizer.js')
  const data = audioVisualizer.getFrequencyData(32, true, 5, false)
  return (
    Array.isArray(data.bars) &&
    data.bars.length === 32 &&
    Array.isArray(data.peaks) &&
    typeof data.bassLevel === 'number'
  )
})

test('Visualizer Diagnostic', 'Three.js 3D WebGL spatial visualizer component exists', () => {
  const visualizerPath = path.join(ROOT, 'src', 'components', 'Hero3DVisualizer.jsx')
  if (!fs.existsSync(visualizerPath)) return false
  const content = fs.readFileSync(visualizerPath, 'utf8')
  return content.includes('THREE.WebGLRenderer') && content.includes('THREE.Scene')
})

// -------------------------------------------------------------
// 4. OFFLINE ASSETS & SERVICE WORKER DIAGNOSTIC
// -------------------------------------------------------------
test('Asset Diagnostic', 'Public directory contains offline audio file', () => {
  const audioPath = path.join(ROOT, 'Public', 'audio', 'wavelength-offline-melody.wav')
  if (!fs.existsSync(audioPath)) return false
  const stat = fs.statSync(audioPath)
  return stat.size > 1000000 // > 1MB
})

test('Asset Diagnostic', 'Public directory contains service worker (sw.js)', () => {
  const swPath = path.join(ROOT, 'Public', 'sw.js')
  if (!fs.existsSync(swPath)) return false
  const content = fs.readFileSync(swPath, 'utf8')
  return content.includes('wavelength-offline-melody.wav') && content.includes('addEventListener')
})

test('Asset Diagnostic', 'Public directory contains icon.svg and manifest.json', () => {
  const iconPath = path.join(ROOT, 'Public', 'icon.svg')
  const manifestPath = path.join(ROOT, 'Public', 'manifest.json')
  return fs.existsSync(iconPath) && fs.existsSync(manifestPath)
})

// -------------------------------------------------------------
// 5. FRONTEND COMPONENTS PARSING & EXPORT INTEGRITY
// -------------------------------------------------------------
const componentFiles = [
  'AboutUs.jsx', 'AiDj.jsx', 'Album.jsx', 'AlbumArt.jsx', 'AudioStudioModal.jsx',
  'AuthScreen.jsx', 'Hero3DVisualizer.jsx', 'ImmersiveMode.jsx', 'ImportYouTubeModal.jsx', 'LandingPage.jsx', 'Library.jsx',
  'LyricsView.jsx', 'OnboardingScreen.jsx', 'OpenWorldGame.jsx', 'PlayerBar.jsx', 'Queue.jsx',
  'Radio.jsx', 'RealLogos.jsx', 'SearchBar.jsx', 'Sidebar.jsx',
  'TrackRow.jsx', 'VideoStreamPlayer.jsx', 'WaveformSeek.jsx', 'YouTubeMusicBrowser.jsx', 'AudioSpectrumVisualizer.jsx',
  'MusicLaunchpad.jsx', 'SpotifyChannel.jsx'
]

test('Component Diagnostic', 'All 27 component files exist and have valid component exports', () => {
  for (const file of componentFiles) {
    const fullPath = path.join(ROOT, 'src', 'components', file)
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Missing component file: ${file}`)
    }
    const code = fs.readFileSync(fullPath, 'utf8')
    if (!code.includes('export default') && !code.includes('export function')) {
      throw new Error(`Component ${file} does not have default or named component exports`)
    }
  }
  return true
})

test('Component Diagnostic', 'TrackRow.jsx and Hero3DVisualizer.jsx are optimized with React.memo', () => {
  const trackRowPath = path.join(ROOT, 'src', 'components', 'TrackRow.jsx')
  const visualizerPath = path.join(ROOT, 'src', 'components', 'Hero3DVisualizer.jsx')
  const trackRowCode = fs.readFileSync(trackRowPath, 'utf8')
  const visualizerCode = fs.readFileSync(visualizerPath, 'utf8')
  return (
    (trackRowCode.includes('export default memo(TrackRow)') || trackRowCode.includes('memo(')) &&
    (visualizerCode.includes('export default memo(Hero3DVisualizer)') || visualizerCode.includes('memo('))
  )
})

// -------------------------------------------------------------
// 6. MOBILE APP DIAGNOSTIC
// -------------------------------------------------------------
test('Mobile Diagnostic', 'mobile/App.js exists and is configured for Expo & WebView', () => {
  const mobileAppPath = path.join(ROOT, 'mobile', 'App.js')
  if (!fs.existsSync(mobileAppPath)) return false
  const code = fs.readFileSync(mobileAppPath, 'utf8')
  return code.includes('WebView') && code.includes('wavelength-wheat-nu.vercel.app')
})

test('Mobile Diagnostic', 'mobile/app.json contains valid Expo configuration', () => {
  const appJsonPath = path.join(ROOT, 'mobile', 'app.json')
  if (!fs.existsSync(appJsonPath)) return false
  const json = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'))
  return json.expo && json.expo.name === 'Wavelength' && (json.expo.slug === 'wavelength' || json.expo.slug === 'wavelength-music')
})

// -------------------------------------------------------------
// 7. BUILD CONFIGURATION DIAGNOSTIC
// -------------------------------------------------------------
test('Config Diagnostic', 'vite.config.js declares publicDir as Public', () => {
  const vitePath = path.join(ROOT, 'vite.config.js')
  const content = fs.readFileSync(vitePath, 'utf8')
  return content.includes("publicDir: 'Public'")
})

test('Config Diagnostic', 'vercel.json configures outputDirectory as dist', () => {
  const vercelPath = path.join(ROOT, 'vercel.json')
  const json = JSON.parse(fs.readFileSync(vercelPath, 'utf8'))
  return json.outputDirectory === 'dist'
})

console.log('='.repeat(70))
console.log(`DIAGNOSTIC SUMMARY: ${results.passed} PASSED | ${results.failed} FAILED | ${results.warnings} WARNINGS`)
console.log('='.repeat(70))

if (results.failed > 0) {
  process.exit(1)
} else {
  process.exit(0)
}
