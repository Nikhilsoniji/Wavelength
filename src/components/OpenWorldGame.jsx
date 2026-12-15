import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  Gamepad2,
  Play,
  Pause,
  SkipForward,
  Zap,
  ArrowUp,
  Trophy,
  Compass,
  Sparkles,
  X,
  RotateCcw,
} from 'lucide-react'
import { usePlayerStore } from '../store/usePlayerStore'
import { audioVisualizer } from '../utils/audioVisualizer'
import { playSoundEffect } from '../utils/soundFX'
import { haptics } from '../utils/haptics'

const HIGH_SCORE_KEY = 'wavelength_openworld_highscore'

function terrainHeight(x, z) {
  return (
    Math.sin(x * 0.045) * Math.cos(z * 0.045) * 3.4 +
    Math.sin(x * 0.11 + z * 0.08) * 1.1
  )
}

export default function OpenWorldGame({ onExit }) {
  const mountRef = useRef(null)
  const keysRef = useRef(new Set())
  const touchMoveRef = useRef({ forward: 0, turn: 0, boost: false, jump: false })
  const cameraYawOffsetRef = useRef(0)

  const track = usePlayerStore((s) => s.currentTrack())
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const toggle = usePlayerStore((s) => s.toggle)
  const next = usePlayerStore((s) => s.next)

  const isPlayingRef = useRef(isPlaying)
  const hueRef = useRef(track?.hue || 195)

  useEffect(() => {
    isPlayingRef.current = isPlaying
  }, [isPlaying])

  useEffect(() => {
    hueRef.current = track?.hue || 195
  }, [track?.hue])

  const [hud, setHud] = useState({
    score: 0,
    orbs: 0,
    combo: 1,
    speedKmh: 0,
    x: 0,
    z: 0,
  })
  const [highScore, setHighScore] = useState(() => {
    try {
      return Number(localStorage.getItem(HIGH_SCORE_KEY) || 0)
    } catch {
      return 0
    }
  })
  const [bannerMsg, setBannerMsg] = useState('Explore the Sonic Horizon • Fly through Warp Rings & Collect Orbs')

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    // Scene, Camera, Renderer
    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x06060e, 0.0115)

    const camera = new THREE.PerspectiveCamera(
      65,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      450
    )

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    })
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(0x06060e, 1)
    container.appendChild(renderer.domElement)

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.45)
    scene.add(ambientLight)

    const dirLight = new THREE.DirectionalLight(0x00f2fe, 1.3)
    dirLight.position.set(30, 50, 20)
    scene.add(dirLight)

    const playerLight = new THREE.PointLight(0xff2e93, 2.2, 26)
    scene.add(playerLight)

    // 1. Infinite-feeling Procedural Terrain Mesh (recenters on player)
    const TERRAIN_SIZE = 240
    const TERRAIN_SEG = 56
    const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_SEG)
    terrainGeo.rotateX(-Math.PI / 2)
    const terrainMat = new THREE.MeshBasicMaterial({
      color: 0x00f2fe,
      wireframe: true,
      transparent: true,
      opacity: 0.32,
    })
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat)
    scene.add(terrainMesh)

    // Solid dark floor beneath wireframe for depth
    const floorGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 28, 28)
    floorGeo.rotateX(-Math.PI / 2)
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x090b18,
      roughness: 0.85,
      metalness: 0.2,
    })
    const floorMesh = new THREE.Mesh(floorGeo, floorMat)
    floorMesh.position.y = -0.18
    scene.add(floorMesh)

    // 2. Starfield Sky
    const starCount = 1200
    const starPos = new Float32Array(starCount * 3)
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 420
      starPos[i * 3 + 1] = 18 + Math.random() * 140
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 420
    }
    const starGeo = new THREE.BufferGeometry()
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
    const starMat = new THREE.PointsMaterial({
      color: 0xe2f9ff,
      size: 0.85,
      transparent: true,
      opacity: 0.75,
    })
    const stars = new THREE.Points(starGeo, starMat)
    scene.add(stars)

    // 3. Player Hover-Craft (3D Sonic Glider)
    const playerGroup = new THREE.Group()
    const bodyGeo = new THREE.ConeGeometry(0.95, 3.2, 6)
    bodyGeo.rotateX(Math.PI / 2)
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x161a36,
      emissive: 0x00f2fe,
      emissiveIntensity: 0.45,
      metalness: 0.7,
      roughness: 0.25,
    })
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat)
    playerGroup.add(bodyMesh)

    const wingGeo = new THREE.BoxGeometry(3.4, 0.14, 1.1)
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xff2e93,
      emissive: 0xff2e93,
      emissiveIntensity: 0.55,
      metalness: 0.5,
      roughness: 0.3,
    })
    const wingMesh = new THREE.Mesh(wingGeo, wingMat)
    wingMesh.position.set(0, 0, -0.35)
    playerGroup.add(wingMesh)

    const haloGeo = new THREE.TorusGeometry(1.5, 0.06, 8, 28)
    haloGeo.rotateX(Math.PI / 2)
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x00f2fe,
      transparent: true,
      opacity: 0.65,
    })
    const haloMesh = new THREE.Mesh(haloGeo, haloMat)
    haloMesh.position.y = -0.35
    playerGroup.add(haloMesh)

    scene.add(playerGroup)

    // 4. Audio-Reactive Frequency Monoliths
    const monoliths = []
    const monoGeo = new THREE.BoxGeometry(2.4, 1, 2.4)
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2
      const dist = 36 + (i % 3) * 28
      const mx = Math.cos(angle) * dist
      const mz = Math.sin(angle) * dist
      const mat = new THREE.MeshStandardMaterial({
        color: 0x131632,
        emissive: i % 2 === 0 ? 0x00f2fe : 0x8b5cf6,
        emissiveIntensity: 0.65,
        metalness: 0.6,
        roughness: 0.25,
      })
      const mesh = new THREE.Mesh(monoGeo, mat)
      const baseScale = 12 + (i % 4) * 6
      mesh.position.set(mx, terrainHeight(mx, mz) + baseScale * 0.5, mz)
      mesh.scale.y = baseScale
      scene.add(mesh)
      monoliths.push({ mesh, baseScale, band: i % 24 })
    }

    // 5. Collectible Sonic Orbs
    const orbs = []
    const orbGeo = new THREE.OctahedronGeometry(0.9, 0)
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x00f2fe,
      emissive: 0x00f2fe,
      emissiveIntensity: 0.85,
      roughness: 0.15,
      metalness: 0.4,
    })
    const spawnOrbAround = (orb, px, pz) => {
      const angle = Math.random() * Math.PI * 2
      const dist = 18 + Math.random() * 82
      const ox = px + Math.cos(angle) * dist
      const oz = pz + Math.sin(angle) * dist
      orb.position.set(ox, terrainHeight(ox, oz) + 1.8 + Math.random() * 1.6, oz)
    }
    for (let i = 0; i < 26; i++) {
      const mesh = new THREE.Mesh(orbGeo, orbMat)
      spawnOrbAround(mesh, 0, 0)
      scene.add(mesh)
      orbs.push(mesh)
    }

    // 6. Warp Speed Gates / Rings
    const gates = []
    const gateGeo = new THREE.TorusGeometry(4.2, 0.24, 10, 32)
    const gateMat = new THREE.MeshStandardMaterial({
      color: 0xff2e93,
      emissive: 0xff2e93,
      emissiveIntensity: 0.9,
    })
    const spawnGateAround = (gate, px, pz) => {
      const angle = Math.random() * Math.PI * 2
      const dist = 32 + Math.random() * 75
      const gx = px + Math.cos(angle) * dist
      const gz = pz + Math.sin(angle) * dist
      gate.position.set(gx, terrainHeight(gx, gz) + 4.4, gz)
      gate.rotation.y = Math.random() * Math.PI
    }
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(gateGeo, gateMat)
      spawnGateAround(mesh, 0, 0)
      scene.add(mesh)
      gates.push(mesh)
    }

    // Physics & Game State
    const state = {
      x: 0,
      y: terrainHeight(0, 0) + 1.6,
      z: 0,
      vy: 0,
      yaw: 0,
      speed: 0,
      score: 0,
      orbsCount: 0,
      combo: 1,
      comboTimer: 0,
      boostTimer: 0,
      isGrounded: true,
    }

    let bestScore = highScore
    let lastHudSync = 0
    let bannerTimer = null

    const showBanner = (msg) => {
      setBannerMsg(msg)
      if (bannerTimer) clearTimeout(bannerTimer)
      bannerTimer = setTimeout(() => {
        setBannerMsg('WASD / Arrows to Fly • Shift = Turbo • Space = Jump • Drag = Look')
      }, 2800)
    }

    // Input Listeners
    const onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault()
      }
      keysRef.current.add(e.code)
      if (e.code === 'Escape' && onExit) {
        onExit()
      }
    }
    const onKeyUp = (e) => {
      keysRef.current.delete(e.code)
    }

    let isDragging = false
    let lastPointerX = 0
    const onPointerDown = (e) => {
      isDragging = true
      lastPointerX = e.clientX
    }
    const onPointerMove = (e) => {
      if (!isDragging) return
      const dx = e.clientX - lastPointerX
      lastPointerX = e.clientX
      cameraYawOffsetRef.current -= dx * 0.006
    }
    const onPointerUp = () => {
      isDragging = false
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)

    const onResize = () => {
      if (!container) return
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight)
      camera.updateProjectionMatrix()
      renderer.setSize(container.clientWidth, container.clientHeight)
    }
    window.addEventListener('resize', onResize)

    // Helper to update terrain heightfield centered on snapped grid around player
    const updateTerrainAround = (px, pz, bassBoost) => {
      const snap = TERRAIN_SIZE / TERRAIN_SEG
      const cx = Math.round(px / snap) * snap
      const cz = Math.round(pz / snap) * snap

      terrainMesh.position.set(cx, 0, cz)
      floorMesh.position.set(cx, -0.25, cz)

      const pos = terrainGeo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i) + cx
        const vz = pos.getZ(i) + cz
        const h = terrainHeight(vx, vz) + bassBoost * Math.sin(vx * 0.08 + vz * 0.08) * 0.6
        pos.setY(i, h)
      }
      pos.needsUpdate = true

      const fPos = floorGeo.attributes.position
      for (let i = 0; i < fPos.count; i++) {
        const vx = fPos.getX(i) + cx
        const vz = fPos.getZ(i) + cz
        fPos.setY(i, terrainHeight(vx, vz))
      }
      fPos.needsUpdate = true
    }

    // Main 60fps Game Loop
    let animId = null
    let prevTime = performance.now()
    const tempColor = new THREE.Color()

    const animate = (now) => {
      animId = requestAnimationFrame(animate)
      const dt = Math.min(0.05, (now - prevTime) / 1000)
      prevTime = now

      const keys = keysRef.current
      const tm = touchMoveRef.current

      const forwardInput =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) +
        tm.forward
      const turnInput =
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) +
        tm.turn
      const isBoosting =
        keys.has('ShiftLeft') || keys.has('ShiftRight') || tm.boost || state.boostTimer > 0
      const wantsJump = keys.has('Space') || tm.jump

      if (state.boostTimer > 0) state.boostTimer = Math.max(0, state.boostTimer - dt)
      if (state.comboTimer > 0) {
        state.comboTimer -= dt
        if (state.comboTimer <= 0) state.combo = 1
      }

      // Steering & Speed
      state.yaw += turnInput * 2.2 * dt
      const maxSpeed = isBoosting ? 54 : 30
      const accel = isBoosting ? 64 : 38
      if (Math.abs(forwardInput) > 0.05) {
        state.speed += forwardInput * accel * dt
      } else {
        state.speed *= Math.pow(0.18, dt)
      }
      state.speed = Math.max(-14, Math.min(maxSpeed, state.speed))

      // Move forward along yaw
      state.x += Math.sin(state.yaw) * state.speed * dt
      state.z += Math.cos(state.yaw) * state.speed * dt

      // Terrain & Jump Physics
      const groundY = terrainHeight(state.x, state.z) + 1.5
      if (wantsJump && state.isGrounded) {
        state.vy = 13.5
        state.isGrounded = false
        haptics.impact()
      }
      state.vy -= 28 * dt
      state.y += state.vy * dt
      if (state.y <= groundY) {
        state.y = groundY
        state.vy = 0
        state.isGrounded = true
      }

      // Update player mesh
      playerGroup.position.set(state.x, state.y, state.z)
      playerGroup.rotation.y = state.yaw
      playerGroup.rotation.z = THREE.MathUtils.lerp(playerGroup.rotation.z, -turnInput * 0.38, 0.14)
      playerGroup.rotation.x = THREE.MathUtils.lerp(
        playerGroup.rotation.x,
        (state.speed / 54) * 0.12,
        0.1
      )
      haloMesh.rotation.z += dt * (isBoosting ? 6 : 2)
      playerLight.position.set(state.x, state.y + 2.2, state.z)

      // Audio-reactive spectrum
      const spectrum = audioVisualizer.getFrequencyData(24, isPlayingRef.current, now / 1000, true)
      const bass = spectrum.bassLevel || 0
      const hueNorm = ((hueRef.current % 360) + 360) % 360 / 360
      tempColor.setHSL(hueNorm, 0.9, 0.55)
      terrainMat.color.lerp(tempColor, 0.08)
      terrainMat.opacity = 0.24 + bass * 0.35

      updateTerrainAround(state.x, state.z, bass)

      // Update monoliths
      for (let i = 0; i < monoliths.length; i++) {
        const m = monoliths[i]
        const energy = spectrum.bars[m.band] || 0
        const targetH = m.baseScale * (0.65 + energy * 1.8)
        m.mesh.scale.y = THREE.MathUtils.lerp(m.mesh.scale.y, targetH, 0.2)
        const baseY = terrainHeight(m.mesh.position.x, m.mesh.position.z)
        m.mesh.position.y = baseY + m.mesh.scale.y * 0.5
        m.mesh.material.emissiveIntensity = 0.4 + energy * 1.4
      }

      // Check Orb collisions & respawn far orbs
      for (let i = 0; i < orbs.length; i++) {
        const orb = orbs[i]
        orb.rotation.y += dt * 2.2
        orb.rotation.x += dt * 1.1
        const dx = orb.position.x - state.x
        const dz = orb.position.z - state.z
        const distSq = dx * dx + dz * dz

        // Magnetic pull
        if (distSq < 48) {
          orb.position.x = THREE.MathUtils.lerp(orb.position.x, state.x, 0.14)
          orb.position.z = THREE.MathUtils.lerp(orb.position.z, state.z, 0.14)
          orb.position.y = THREE.MathUtils.lerp(orb.position.y, state.y, 0.14)
        }

        if (distSq < 9.5) {
          state.orbsCount += 1
          state.combo = Math.min(8, state.combo + 1)
          state.comboTimer = 5.5
          state.score += 100 * state.combo
          playSoundEffect('hihat')
          haptics.impact()
          spawnOrbAround(orb, state.x, state.z)
          showBanner(`✨ Sonic Orb +${100 * state.combo} (${state.combo}x Combo!)`)
        } else if (distSq > 135 * 135) {
          spawnOrbAround(orb, state.x, state.z)
        }
      }

      // Check Warp Gate collisions
      for (let i = 0; i < gates.length; i++) {
        const gate = gates[i]
        gate.rotation.z += dt * 0.8
        const dx = gate.position.x - state.x
        const dz = gate.position.z - state.z
        const distSq = dx * dx + dz * dz
        if (distSq < 25) {
          state.score += 250 * state.combo
          state.boostTimer = 2.6
          state.combo = Math.min(8, state.combo + 1)
          state.comboTimer = 6.0
          playSoundEffect('cosmic')
          haptics.impact()
          spawnGateAround(gate, state.x, state.z)
          showBanner(`⚡ WARP GATE! +${250 * state.combo} pts • Turbo Boost!`)
        } else if (distSq > 150 * 150) {
          spawnGateAround(gate, state.x, state.z)
        }
      }

      // Stars follow player subtly
      stars.position.set(state.x * 0.85, 0, state.z * 0.85)

      // Smooth 3rd-person follow camera
      const camYaw = state.yaw + cameraYawOffsetRef.current
      const camDist = isBoosting ? 13.5 : 11.2
      const camHeight = 4.8
      const desiredCamX = state.x - Math.sin(camYaw) * camDist
      const desiredCamZ = state.z - Math.cos(camYaw) * camDist
      const desiredCamY = Math.max(terrainHeight(desiredCamX, desiredCamZ) + 2.2, state.y + camHeight)

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, desiredCamX, 0.12)
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, desiredCamY, 0.12)
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, desiredCamZ, 0.12)
      camera.lookAt(state.x + Math.sin(state.yaw) * 6, state.y + 1.1, state.z + Math.cos(state.yaw) * 6)

      renderer.render(scene, camera)

      // Throttle React HUD updates (~12fps) for smooth 60fps WebGL
      if (now - lastHudSync > 80) {
        lastHudSync = now
        if (state.score > bestScore) {
          bestScore = state.score
          setHighScore(bestScore)
          try {
            localStorage.setItem(HIGH_SCORE_KEY, String(bestScore))
          } catch {}
        }
        setHud({
          score: state.score,
          orbs: state.orbsCount,
          combo: state.combo,
          speedKmh: Math.round(Math.abs(state.speed) * 4.2),
          x: Math.round(state.x),
          z: Math.round(state.z),
        })
      }
    }

    animId = requestAnimationFrame(animate)

    return () => {
      if (animId) cancelAnimationFrame(animId)
      if (bannerTimer) clearTimeout(bannerTimer)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('resize', onResize)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)

      terrainGeo.dispose()
      terrainMat.dispose()
      floorGeo.dispose()
      floorMat.dispose()
      starGeo.dispose()
      starMat.dispose()
      bodyGeo.dispose()
      bodyMat.dispose()
      wingGeo.dispose()
      wingMat.dispose()
      haloGeo.dispose()
      haloMat.dispose()
      monoGeo.dispose()
      orbGeo.dispose()
      orbMat.dispose()
      gateGeo.dispose()
      gateMat.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [onExit])

  return (
    <div className="openworld-container">
      {/* 3D WebGL Canvas Mount */}
      <div ref={mountRef} className="openworld-canvas-mount" />

      {/* Top Game HUD */}
      <div className="openworld-hud-top">
        <div className="openworld-brand-pill">
          <Gamepad2 size={16} className="text-cyan" />
          <span>SONIC HORIZON 3D</span>
        </div>

        <div className="openworld-stats-row">
          <div className="ow-stat-card">
            <span className="ow-stat-label">SCORE</span>
            <span className="ow-stat-val text-cyan">{hud.score.toLocaleString()}</span>
          </div>
          <div className="ow-stat-card">
            <span className="ow-stat-label">COMBO</span>
            <span className="ow-stat-val text-accent">{hud.combo}x</span>
          </div>
          <div className="ow-stat-card">
            <span className="ow-stat-label">ORBS</span>
            <span className="ow-stat-val">{hud.orbs}</span>
          </div>
          <div className="ow-stat-card">
            <span className="ow-stat-label">SPEED</span>
            <span className="ow-stat-val">{hud.speedKmh} km/h</span>
          </div>
          <div className="ow-stat-card">
            <Trophy size={12} className="text-cyan" />
            <span className="ow-stat-label">BEST</span>
            <span className="ow-stat-val">{highScore.toLocaleString()}</span>
          </div>
        </div>

        <div className="openworld-top-actions">
          <button
            className="ow-icon-btn"
            onClick={() => {
              cameraYawOffsetRef.current = 0
            }}
            title="Reset Camera Behind Craft"
            aria-label="Reset Camera"
          >
            <RotateCcw size={16} />
          </button>
          {onExit && (
            <button
              className="ow-icon-btn ow-exit-btn"
              onClick={onExit}
              title="Exit 3D World (Esc)"
              aria-label="Exit 3D World"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Live Event Banner */}
      <div className="openworld-banner-pill">
        <Sparkles size={14} className="text-cyan" />
        <span>{bannerMsg}</span>
      </div>

      {/* Bottom HUD: Coords, Music Controls & Touch Controls */}
      <div className="openworld-hud-bottom">
        <div className="ow-music-dock">
          <div className="ow-coords-pill">
            <Compass size={13} className="text-cyan" />
            <span>
              X:{hud.x} Z:{hud.z}
            </span>
          </div>
          {track && (
            <div className="ow-now-playing">
              <div className="ow-track-meta">
                <span className="ow-track-title">{track.title}</span>
                <span className="ow-track-artist">{track.artist}</span>
              </div>
              <button className="ow-music-btn" onClick={toggle} aria-label={isPlaying ? 'Pause' : 'Play'}>
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button className="ow-music-btn" onClick={next} aria-label="Next Track">
                <SkipForward size={15} />
              </button>
            </div>
          )}
        </div>

        {/* Touch / On-screen Flight Pad */}
        <div className="ow-touch-controls">
          <div className="ow-dpad">
            <button
              className="ow-pad-btn"
              onPointerDown={() => (touchMoveRef.current.turn = 1)}
              onPointerUp={() => (touchMoveRef.current.turn = 0)}
              onPointerLeave={() => (touchMoveRef.current.turn = 0)}
              aria-label="Turn Left"
            >
              ◀
            </button>
            <button
              className="ow-pad-btn"
              onPointerDown={() => (touchMoveRef.current.forward = 1)}
              onPointerUp={() => (touchMoveRef.current.forward = 0)}
              onPointerLeave={() => (touchMoveRef.current.forward = 0)}
              aria-label="Fly Forward"
            >
              ▲
            </button>
            <button
              className="ow-pad-btn"
              onPointerDown={() => (touchMoveRef.current.turn = -1)}
              onPointerUp={() => (touchMoveRef.current.turn = 0)}
              onPointerLeave={() => (touchMoveRef.current.turn = 0)}
              aria-label="Turn Right"
            >
              ▶
            </button>
          </div>
          <div className="ow-action-pads">
            <button
              className="ow-boost-btn"
              onPointerDown={() => (touchMoveRef.current.boost = true)}
              onPointerUp={() => (touchMoveRef.current.boost = false)}
              onPointerLeave={() => (touchMoveRef.current.boost = false)}
            >
              <Zap size={15} />
              <span>BOOST</span>
            </button>
            <button
              className="ow-jump-btn"
              onPointerDown={() => (touchMoveRef.current.jump = true)}
              onPointerUp={() => (touchMoveRef.current.jump = false)}
              onPointerLeave={() => (touchMoveRef.current.jump = false)}
            >
              <ArrowUp size={15} />
              <span>JUMP</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
