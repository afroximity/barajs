import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import './App.css'
import './App-part2.css'
import './App-part3.css'

// ═══════════════════════════════════════
// TIME ENGINE — Ankara UTC+3
// ═══════════════════════════════════════

function getAnkaraTime() {
  const now = new Date()
  const utc = now.getTime() + now.getTimezoneOffset() * 60000
  const ankara = new Date(utc + 3 * 3600000)
  return ankara
}

function getTimeOfDay(h, m) {
  const t = h + m / 60
  if (t < 5) return 'night'
  if (t < 7) return 'dawn'
  if (t < 10) return 'morning'
  if (t < 14) return 'noon'
  if (t < 17) return 'afternoon'
  if (t < 19) return 'sunset'
  if (t < 21) return 'dusk'
  return 'night'
}

function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)) }

function lerpColor(c1, c2, t) {
  const r1 = parseInt(c1.slice(1, 3), 16), g1 = parseInt(c1.slice(3, 5), 16), b1 = parseInt(c1.slice(5, 7), 16)
  const r2 = parseInt(c2.slice(1, 3), 16), g2 = parseInt(c2.slice(3, 5), 16), b2 = parseInt(c2.slice(5, 7), 16)
  const r = Math.round(lerp(r1, r2, t)), g = Math.round(lerp(g1, g2, t)), b = Math.round(lerp(b1, b2, t))
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}

const SKY_PHASES = [
  { hour: 0, top: '#050510', bot: '#0a0a1a' },
  { hour: 5, top: '#0a0a2e', bot: '#1a1040' },
  { hour: 6, top: '#2d1b69', bot: '#e8734a' },
  { hour: 7, top: '#4a90d9', bot: '#f7c948' },
  { hour: 8, top: '#5ba3e6', bot: '#87ceeb' },
  { hour: 10, top: '#4a90d9', bot: '#87ceeb' },
  { hour: 14, top: '#4a85cc', bot: '#7ec8e3' },
  { hour: 16, top: '#6b8caa', bot: '#e8a84c' },
  { hour: 17.5, top: '#cc6633', bot: '#ff6b35' },
  { hour: 18.5, top: '#4a2d6b', bot: '#cc4444' },
  { hour: 19.5, top: '#1a1040', bot: '#2d1b50' },
  { hour: 21, top: '#0a0a1a', bot: '#0f0f2a' },
  { hour: 24, top: '#050510', bot: '#0a0a1a' },
]

function getSkyColors(h, m) {
  const t = h + m / 60
  let i = 0
  for (; i < SKY_PHASES.length - 1; i++) {
    if (t < SKY_PHASES[i + 1].hour) break
  }
  const p1 = SKY_PHASES[i], p2 = SKY_PHASES[Math.min(i + 1, SKY_PHASES.length - 1)]
  const range = p2.hour - p1.hour
  const frac = range > 0 ? (t - p1.hour) / range : 0
  return {
    top: lerpColor(p1.top, p2.top, frac),
    bot: lerpColor(p1.bot, p2.bot, frac),
  }
}

function getCelestialPosition(h, m) {
  const t = h + m / 60
  // Sun: rises 5:30, peaks 12:00, sets 18:30
  const sunProgress = Math.max(0, Math.min(1, (t - 5.5) / 13))
  const sunX = sunProgress * 90 + 5
  const sunY = Math.sin(sunProgress * Math.PI) * 60 + 10
  const sunVisible = t > 5.5 && t < 19

  // Moon: rises 19:00, peaks 01:00, sets 06:00
  let moonT = t >= 19 ? t - 19 : t + 5
  const moonProgress = Math.max(0, Math.min(1, moonT / 11))
  const moonX = moonProgress * 85 + 8
  const moonY = Math.sin(moonProgress * Math.PI) * 50 + 15
  const moonVisible = t >= 19 || t < 6

  return { sunX, sunY, sunVisible, moonX, moonY, moonVisible }
}

function getStarOpacity(h) {
  if (h >= 21 || h < 5) return 1
  if (h >= 5 && h < 7) return Math.max(0, 1 - (h - 5) / 2)
  if (h >= 18 && h < 21) return Math.min(1, (h - 18) / 3)
  return 0
}

function getCityBrightness(t) {
  // t = h + m/60 (float)
  if (t >= 8  && t < 17) return 1
  if (t >= 17 && t < 19) return lerp(1,    0.78, (t - 17) / 2)   // dusk — gentle fade
  if (t >= 19 && t < 23) return lerp(0.78, 0.60, (t - 19) / 4)   // evening → midnight
  if (t >= 23)            return lerp(0.60, 0.52, (t - 23) / 2)   // 23→24 crossing
  if (t < 1)              return lerp(0.60, 0.52, (t + 1)  / 2)   // 0→1 (same span)
  if (t >= 1  && t < 5)  return lerp(0.52, 0.44, (t - 1)  / 4)   // deep night
  if (t >= 5  && t < 8)  return lerp(0.44, 1,    (t - 5)  / 3)   // dawn
  return 0.6
}

function getWindowLightOpacity(h) {
  if (h >= 19 || h < 6) return 1
  if (h >= 17 && h < 19) return (h - 17) / 2
  if (h >= 6 && h < 8) return 1 - (h - 6) / 2
  return 0
}

function getLampOpacity(h) {
  if (h >= 19 || h < 6) return 1
  if (h >= 17 && h < 19) return (h - 17) / 2
  if (h >= 6 && h < 7) return 1 - (h - 6)
  return 0
}

// ═══════════════════════════════════════
// STATUS HELPERS
// ═══════════════════════════════════════

function getStatusColor(pct) {
  if (pct >= 60) return '#2ecc71'
  if (pct >= 30) return '#f39c12'
  return '#e74c3c'
}

function getStatusText(pct) {
  if (pct >= 60) return 'IYI SEVIYE'
  if (pct >= 30) return 'ORTA SEVIYE'
  if (pct >= 15) return 'DUSUK SEVIYE'
  return 'KRITIK SEVIYE!'
}

function getWaterColor() {
  return 'linear-gradient(180deg, #3282b8, #0f4c75)'
}

function getWeatherEmoji(code) {
  if (!code) return '☀️'
  const id = String(code)
  if (id.startsWith('2')) return '⛈️'
  if (id.startsWith('3')) return '🌧️'
  if (id.startsWith('5')) return '🌧️'
  if (id.startsWith('6')) return '❄️'
  if (id === '800') return '☀️'
  if (id.startsWith('80')) return '☁️'
  return '🌫️'
}

function getWeatherCondition(code) {
  if (!code) return 'clear'
  const id = String(code)
  if (id.startsWith('2')) return 'thunderstorm'
  if (id.startsWith('3')) return 'drizzle'
  if (id.startsWith('5')) return 'rain'
  if (id.startsWith('6')) return 'snow'
  if (id === '800') return 'clear'
  if (id.startsWith('80')) return 'clouds'
  return 'fog'
}

// ═══════════════════════════════════════
// SUBCOMPONENTS
// ═══════════════════════════════════════

function Stars() {
  const stars = useMemo(() =>
    Array.from({ length: 80 }, (_, i) => ({
      key: i,
      left: Math.random() * 100 + '%',
      top: Math.random() * 70 + '%',
      delay: Math.random() * 3 + 's',
      big: Math.random() > 0.7,
    })), []
  )
  return (
    <div className="stars-layer">
      {stars.map(s => (
        <div key={s.key} className={`star ${s.big ? 'big' : 'small'}`} style={{
          left: s.left, top: s.top,
          animationDelay: s.delay,
        }} />
      ))}
    </div>
  )
}

function CloudLayer({ weatherCondition }) {
  const cloudCount = weatherCondition === 'clouds' ? 8 : weatherCondition === 'clear' ? 2 : 4
  const clouds = useMemo(() =>
    Array.from({ length: cloudCount }, (_, i) => ({
      key: i,
      top: 5 + Math.random() * 25 + '%',
      width: 60 + Math.random() * 80 + 'px',
      duration: 40 + Math.random() * 60 + 's',
      delay: -(Math.random() * 60) + 's',
      opacity: 0.4 + Math.random() * 0.4,
    })), [cloudCount]
  )
  return (
    <div className="clouds-layer">
      {clouds.map(c => (
        <div key={c.key} className="cloud" style={{
          top: c.top, width: c.width,
          animationDuration: c.duration,
          animationDelay: c.delay,
          opacity: c.opacity,
        }} />
      ))}
    </div>
  )
}

function RainEffect({ condition }) {
  const count = condition === 'drizzle' ? 70 : 160
  const drops = useMemo(() =>
    Array.from({ length: count }, (_, i) => ({
      key: i,
      left: Math.random() * 110 - 5 + '%',
      height: condition === 'drizzle' ? 6 + Math.random() * 10 + 'px' : 16 + Math.random() * 28 + 'px',
      duration: condition === 'drizzle' ? 0.6 + Math.random() * 0.5 + 's' : 0.2 + Math.random() * 0.25 + 's',
      delay: Math.random() * 2 + 's',
      opacity: condition === 'drizzle' ? 0.4 + Math.random() * 0.3 : 0.6 + Math.random() * 0.35,
    })), [count, condition]
  )
  return (
    <>
      <div className="weather-rain">
        {drops.map(d => (
          <div key={d.key} className="raindrop" style={{
            left: d.left, height: d.height, opacity: d.opacity,
            animationDuration: d.duration,
            animationDelay: d.delay,
          }} />
        ))}
      </div>
      {condition === 'thunderstorm' && <LightningEffect />}
    </>
  )
}

function SnowEffect() {
  const flakes = useMemo(() =>
    Array.from({ length: 110 }, (_, i) => ({
      key: i,
      left: Math.random() * 110 - 5 + '%',
      size: 3 + Math.random() * 5 + 'px',
      duration: 3 + Math.random() * 5 + 's',
      delay: Math.random() * 4 + 's',
      opacity: 0.6 + Math.random() * 0.4,
    })), []
  )
  return (
    <div className="weather-snow">
      {flakes.map(f => (
        <div key={f.key} className="snowflake" style={{
          left: f.left, width: f.size, height: f.size, opacity: f.opacity,
          animationDuration: f.duration,
          animationDelay: f.delay,
        }} />
      ))}
    </div>
  )
}

function WeatherEffects({ condition }) {
  if (condition === 'rain' || condition === 'drizzle' || condition === 'thunderstorm') {
    return <RainEffect condition={condition} />
  }
  if (condition === 'snow') return <SnowEffect />
  if (condition === 'fog') return <div className="weather-fog" />
  return null
}

function LightningEffect() {
  const [flash, setFlash] = useState(false)
  useEffect(() => {
    const strike = () => {
      setFlash(true)
      setTimeout(() => setFlash(false), 200)
    }
    const id = setInterval(strike, 5000 + Math.random() * 10000)
    return () => clearInterval(id)
  }, [])
  return flash ? <div className="lightning-flash" /> : null
}

function Birds() {
  const [birds, setBirds] = useState([])
  useEffect(() => {
    const spawn = () => {
      const id = Date.now()
      const bird = {
        id,
        top: 8 + Math.random() * 25 + '%',
        duration: 12 + Math.random() * 15 + 's',
      }
      setBirds(prev => [...prev.slice(-4), bird])
    }
    const id = setInterval(spawn, 6000 + Math.random() * 8000)
    spawn()
    return () => clearInterval(id)
  }, [])
  return (
    <>
      {birds.map(b => (
        <div key={b.id} className="bird flap" style={{
          top: b.top,
          animationDuration: b.duration,
        }} />
      ))}
    </>
  )
}

function TurkishFlag() {
  return (
    <div className="flag-pole" style={{ left: '25%' }}>
      <div className="flag-pole-top" />
      <div className="flag-fabric">
        <div className="flag-crescent" />
        <div className="flag-star-shape" />
      </div>
      <div className="flag-pole-shaft" />
    </div>
  )
}

function StreetLamps({ opacity }) {
  const lamps = useMemo(() => [
    { left: '15%' }, { left: '35%' }, { left: '65%' }, { left: '85%' },
  ], [])
  return (
    <>
      {lamps.map((l, i) => (
        <div key={i} className="street-lamp" style={{ left: l.left }}>
          <div className="lamp-arm" />
          <div className="lamp-light-glow" style={{ opacity }} />
          <div className="lamp-post" />
        </div>
      ))}
    </>
  )
}

function RoadCars({ isNight }) {
  const [cars, setCars] = useState([])
  useEffect(() => {
    const spawn = () => {
      const id = Date.now()
      setCars(prev => [...prev.slice(-2), { id, duration: 15 + Math.random() * 20 + 's' }])
    }
    const iv = setInterval(spawn, 8000 + Math.random() * 12000)
    spawn()
    return () => clearInterval(iv)
  }, [])
  return (
    <>
      {cars.map(c => (
        <div key={c.id} className="road-car" style={{ animationDuration: c.duration }}>
          <div className="car-body" />
          {isNight && <div className="car-headlight" style={{ right: -3 }} />}
        </div>
      ))}
    </>
  )
}

function ChimneySmoke() {
  const smokes = useMemo(() => [
    { left: '30%', bottom: '42%' },
    { left: '62%', bottom: '45%' },
  ], [])
  return (
    <>
      {smokes.map((s, i) => (
        <div key={i} className="chimney-smoke" style={{ left: s.left, bottom: s.bottom }}>
          <div className="smoke-puff" style={{ width: 6, height: 6, animationDelay: '0s' }} />
          <div className="smoke-puff" style={{ width: 4, height: 4, left: 4, animationDelay: '1.5s' }} />
        </div>
      ))}
    </>
  )
}

function Fireflies({ visible }) {
  const flies = useMemo(() =>
    Array.from({ length: 8 }, (_, i) => ({
      key: i,
      left: 20 + Math.random() * 60 + '%',
      bottom: 10 + Math.random() * 30 + '%',
      delay: Math.random() * 5 + 's',
    })), []
  )
  if (!visible) return null
  return (
    <>
      {flies.map(f => (
        <div key={f.key} className="firefly" style={{
          left: f.left, bottom: f.bottom,
          animationDelay: f.delay,
        }} />
      ))}
    </>
  )
}

function WindowLights({ opacity }) {
  const lights = useMemo(() =>
    Array.from({ length: 30 }, (_, i) => ({
      key: i,
      left: 10 + Math.random() * 80 + '%',
      bottom: 2 + Math.random() * 85 + '%',
      delay: Math.random() * 3 + 's',
    })), []
  )
  return (
    <div className="city-lights" style={{ opacity }}>
      {lights.map(l => (
        <div key={l.key} className="window-light" style={{
          left: l.left, bottom: l.bottom,
          animationDelay: l.delay,
        }} />
      ))}
    </div>
  )
}

function DamPopup({ toplam, aktif, connected, lastUpdate }) {
  return (
    <div className="dam-popup">
      <div className="dam-popup-row">
        <span className="dam-popup-label">TOPLAM DOLULUK</span>
        <span className="dam-popup-value" style={{ color: getStatusColor(toplam) }}>
          %{toplam > 0 ? toplam.toFixed(2) : '--'}
        </span>
      </div>
      <div className="dam-popup-row">
        <span className="dam-popup-label">AKTIF DOLULUK</span>
        <span className="dam-popup-value" style={{ color: getStatusColor(aktif) }}>
          %{aktif > 0 ? aktif.toFixed(2) : '--'}
        </span>
      </div>
      <div className="dam-popup-row">
        <span className="dam-popup-label">DURUM</span>
        <span className="dam-popup-value" style={{ color: getStatusColor(toplam) }}>
          {getStatusText(toplam)}
        </span>
      </div>
      <div className="dam-popup-row">
        <span className="dam-popup-label">BAGLANTI</span>
        <span className="dam-popup-value">{connected ? 'CANLI' : 'KOPUK'}</span>
      </div>
      <div className="dam-popup-row">
        <span className="dam-popup-label">SON GUNCELLEME</span>
        <span className="dam-popup-value">{lastUpdate}</span>
      </div>
    </div>
  )
}

function SceneryWater({ moonX, moonVisible }) {
  const waterBg = getWaterColor()

  return (
    <div className="scenery-water-layer">
      <div className="scenery-water-fill" style={{ height: '100%' }}>
        <div className="water-fill-body" style={{ backgroundImage: waterBg }} />
        <div className="water-waves">
          <svg viewBox="0 0 1200 12" preserveAspectRatio="none">
            <path d="M0,6 C50,0 100,12 150,6 C200,0 250,12 300,6 C350,0 400,12 450,6 C500,0 550,12 600,6 C650,0 700,12 750,6 C800,0 850,12 900,6 C950,0 1000,12 1050,6 C1100,0 1150,12 1200,6 V12 H0 Z" fill="rgba(100,180,255,0.4)" />
          </svg>
        </div>
        <div className="water-bubble" style={{ left: '8%', bottom: '10%', animationDelay: '0s' }} />
        <div className="water-bubble" style={{ left: '15%', bottom: '20%', animationDelay: '1.5s' }} />
        <div className="water-bubble" style={{ left: '12%', bottom: '5%', animationDelay: '3s' }} />
        <div className="water-bubble" style={{ left: '20%', bottom: '30%', animationDelay: '2s' }} />
        <div className="fish" style={{ left: '10%', bottom: '15%', animationDelay: '2s' }}>
          <div className="fish-body" />
        </div>
        <div className="fish" style={{ left: '18%', bottom: '25%', animationDelay: '5s' }}>
          <div className="fish-body" />
        </div>
        {/* Moon reflection on water */}
        {moonVisible && (
          <div className="moon-water-reflection" style={{
            position: 'absolute',
            bottom: 0,
            left: `${Math.max(5, Math.min(25, moonX * 0.25))}%`,
            transform: 'translateX(-50%)',
            width: '8%',
            height: '80%',
            background: 'linear-gradient(180deg, rgba(200,220,255,0.15) 0%, rgba(200,220,255,0.05) 40%, transparent 100%)',
            zIndex: 2,
            pointerEvents: 'none',
            animation: 'moonReflectionShimmer 3s ease-in-out infinite alternate',
            maskImage: 'linear-gradient(180deg, white 0%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(180deg, white 0%, transparent 100%)',
          }} />
        )}
      </div>
    </div>
  )
}

function LEDBillboard({ toplam, aktif, weatherTemp, connected }) {
  const statusText = getStatusText(toplam)
  const tempStr = weatherTemp !== null ? `SICAKLIK: ${Math.round(weatherTemp)}°C` : ''
  const text = `    ANKARA BARAJ DOLULUK: %${toplam > 0 ? toplam.toFixed(2) : '--'} ★ AKTIF: %${aktif > 0 ? aktif.toFixed(2) : '--'} ★ DURUM: ${statusText} ★ ${tempStr} ★ ASKI CANLI VERI ★    `

  const textRef = useRef(null)
  const [ledEnd, setLedEnd] = useState('-100%')
  const [duration, setDuration] = useState('30s')

  useEffect(() => {
    if (textRef.current) {
      const w = textRef.current.scrollWidth
      setLedEnd(`-${w}px`)
      setDuration(`${Math.max(15, w / 30)}s`)
    }
  }, [text])

  return (
    <div className="led-billboard">
      <div className="led-frame">
        <div className="led-screen">
          <div ref={textRef} className="led-text"
            style={{ '--led-end': ledEnd, '--led-duration': duration }}>
            {text}
          </div>
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════
// STATS PANEL — Pixel art city info
// ═══════════════════════════════════════

function StatsPanel({ toplam, aktif, weather, time, connected, lastUpdate }) {
  const { h, m } = time
  const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  const statusColor = getStatusColor(toplam)
  const statusText = getStatusText(toplam)

  return (
    <div className="stats-panel">
      {/* Header bar */}
      <div className="stats-header">
        <span className="stats-header-icon">🏔️</span>
        <span>ANKARA</span>
        <span className="stats-header-time">{timeStr}</span>
        <span className="stats-header-live">
          <span className="stats-dot" style={{ background: connected ? '#2ecc71' : '#e74c3c' }} />
          {connected ? 'CANLI' : 'KOPUK'}
        </span>
      </div>

      {/* Landscape 3-column body */}
      <div className="stats-body">

        {/* Column 1: Dam */}
        <div className="stats-col">
          <div className="stats-col-title">
            <span className="stats-col-icon">🏗️</span> BARAJ
          </div>
          <div className="stats-big-value" style={{ color: statusColor }}>
            %{toplam > 0 ? toplam.toFixed(1) : '--'}
          </div>
          <div className="stats-big-label">TOPLAM</div>
          <div className="stats-bar">
            <div className="stats-bar-fill" style={{ width: `${Math.min(toplam, 100)}%`, background: statusColor }} />
          </div>
          <div className="stats-mid-value" style={{ color: getStatusColor(aktif) }}>
            %{aktif > 0 ? aktif.toFixed(1) : '--'}
          </div>
          <div className="stats-big-label">AKTIF</div>
          <div className="stats-bar">
            <div className="stats-bar-fill" style={{ width: `${Math.min(aktif, 100)}%`, background: getStatusColor(aktif) }} />
          </div>
          <div className="stats-status" style={{ color: statusColor }}>{statusText}</div>
        </div>

        {/* Column divider */}
        <div className="stats-col-divider" />

        {/* Column 2: Weather */}
        <div className="stats-col">
          <div className="stats-col-title">
            <span className="stats-col-icon">{getWeatherEmoji(weather.code)}</span> HAVA
          </div>
          <div className="stats-big-value stats-temp-big">
            {weather.temp !== null ? `${Math.round(weather.temp)}°` : '--°'}
          </div>
          {weather.description && (
            <div className="stats-big-label">{weather.description.toUpperCase()}</div>
          )}
          <div className="stats-weather-grid">
            {weather.feelsLike !== null && (
              <div className="stats-weather-item">
                <span className="stats-weather-item-icon">🌡️</span>
                <span>{Math.round(weather.feelsLike)}°</span>
              </div>
            )}
            {weather.wind !== null && (
              <div className="stats-weather-item">
                <span className="stats-weather-item-icon">💨</span>
                <span>{weather.wind.toFixed(1)}</span>
              </div>
            )}
            {weather.humidity !== null && (
              <div className="stats-weather-item">
                <span className="stats-weather-item-icon">💧</span>
                <span>%{weather.humidity}</span>
              </div>
            )}
          </div>
        </div>

        {/* Column divider */}
        <div className="stats-col-divider" />

        {/* Column 3: Status */}
        <div className="stats-col stats-col-status">
          <div className="stats-col-title">
            <span className="stats-col-icon">📡</span> DURUM
          </div>
          <div className="stats-connection">
            <span className="stats-dot-big" style={{ background: connected ? '#2ecc71' : '#e74c3c' }} />
            <span style={{ color: connected ? '#2ecc71' : '#e74c3c' }}>
              {connected ? 'CANLI' : 'KOPUK'}
            </span>
          </div>
          <div className="stats-update-label">SON GUNCELLEME</div>
          <div className="stats-update-time">{lastUpdate}</div>
          <div className="stats-footer-inline">
            ASKI.GOV.TR<br/>BARA.JS v2.0
          </div>
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════
// THEME SELECTOR
// ═══════════════════════════════════════

const THEMES = [
  { id: 'classic',   label: '◈ KLASİK' },
  { id: 'cyberpunk', label: '⬡ CYBER'  },
]

function ThemeSelector({ theme, setTheme, gifMode, setGifMode }) {
  return (
    <div className="theme-selector">
      <div className="theme-selector-label">TEMA</div>
      {THEMES.map(t => (
        <button
          key={t.id}
          className={`theme-btn${theme === t.id ? ' active' : ''}`}
          onClick={() => setTheme(t.id)}
        >
          {t.label}
        </button>
      ))}
      <div className="theme-selector-sep" />
      <button
        className={`theme-btn theme-btn-exp${gifMode ? ' active' : ''}`}
        onClick={() => setGifMode(g => !g)}
        title="Experimental GIF background"
      >
        ▶ GIF
      </button>
      {gifMode && <span className="theme-exp-badge">EXP</span>}
    </div>
  )
}

// ═══════════════════════════════════════
// DEBUG PANEL (dev only)
// ═══════════════════════════════════════

function DebugPanel({ overrides, setOverrides }) {
  const [open, setOpen] = useState(false)
  const isDev = import.meta.env.DEV
  if (!isDev) return null

  const active = overrides.time || overrides.weather || overrides.dam

  return (
    <>
      <button
        className="debug-toggle"
        onClick={() => setOpen(o => !o)}
        style={{
          position: 'fixed', bottom: 70, left: 16, zIndex: 999,
          background: active ? '#e74c3c' : 'rgba(0,0,0,0.6)',
          border: '2px solid rgba(255,255,255,0.2)',
          color: '#fff', padding: '4px 8px', cursor: 'pointer',
          fontFamily: "'Press Start 2P', monospace", fontSize: '6px',
          backdropFilter: 'blur(4px)',
        }}
      >
        {open ? '✕ DEBUG' : '🔧 DEBUG'}{active ? ' ●' : ''}
      </button>

      {open && (
        <div style={{
          position: 'fixed', bottom: 96, left: 16, zIndex: 999,
          background: 'rgba(0,0,0,0.9)', backdropFilter: 'blur(8px)',
          border: '2px solid rgba(255,255,255,0.15)',
          padding: '12px 16px', minWidth: 260,
          fontFamily: "'Press Start 2P', monospace", fontSize: '6px',
          color: '#fff', display: 'flex', flexDirection: 'column', gap: 10,
          maxHeight: '60vh', overflowY: 'auto',
        }}>
          <div style={{ color: '#ffe66d', fontSize: '7px', borderBottom: '1px solid #333', paddingBottom: 6 }}>
            DEBUG PANEL
          </div>

          {/* Time Override */}
          <fieldset style={{ border: '1px solid #333', padding: 8 }}>
            <legend style={{ color: '#3282b8' }}>
              <label>
                <input type="checkbox" checked={!!overrides.time}
                  onChange={e => setOverrides(p => ({
                    ...p,
                    time: e.target.checked ? { h: 12, m: 0 } : null
                  }))}
                /> TIME
              </label>
            </legend>
            {overrides.time && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label>
                  Hour: {String(overrides.time.h).padStart(2, '0')}
                  <input type="range" min={0} max={23} value={overrides.time.h}
                    onChange={e => setOverrides(p => ({
                      ...p, time: { ...p.time, h: +e.target.value }
                    }))}
                    style={{ width: '100%' }}
                  />
                </label>
                <label>
                  Min: {String(overrides.time.m).padStart(2, '0')}
                  <input type="range" min={0} max={59} value={overrides.time.m}
                    onChange={e => setOverrides(p => ({
                      ...p, time: { ...p.time, m: +e.target.value }
                    }))}
                    style={{ width: '100%' }}
                  />
                </label>
              </div>
            )}
          </fieldset>

          {/* Weather Override */}
          <fieldset style={{ border: '1px solid #333', padding: 8 }}>
            <legend style={{ color: '#3282b8' }}>
              <label>
                <input type="checkbox" checked={!!overrides.weather}
                  onChange={e => setOverrides(p => ({
                    ...p,
                    weather: e.target.checked ? { code: 800, temp: 20 } : null
                  }))}
                /> WEATHER
              </label>
            </legend>
            {overrides.weather && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label>
                  Condition:
                  <select value={overrides.weather.code}
                    onChange={e => setOverrides(p => ({
                      ...p, weather: { ...p.weather, code: +e.target.value }
                    }))}
                    style={{ width: '100%', background: '#222', color: '#fff', border: '1px solid #444', fontFamily: 'inherit', fontSize: 'inherit' }}
                  >
                    <option value={800}>☀️ Clear</option>
                    <option value={801}>☁️ Clouds</option>
                    <option value={500}>🌧️ Rain</option>
                    <option value={300}>🌧️ Drizzle</option>
                    <option value={200}>⛈️ Thunderstorm</option>
                    <option value={600}>❄️ Snow</option>
                    <option value={741}>🌫️ Fog</option>
                  </select>
                </label>
                <label>
                  Temp: {overrides.weather.temp}°C
                  <input type="range" min={-20} max={45} value={overrides.weather.temp}
                    onChange={e => setOverrides(p => ({
                      ...p, weather: { ...p.weather, temp: +e.target.value }
                    }))}
                    style={{ width: '100%' }}
                  />
                </label>
              </div>
            )}
          </fieldset>

          {/* Dam Override */}
          <fieldset style={{ border: '1px solid #333', padding: 8 }}>
            <legend style={{ color: '#3282b8' }}>
              <label>
                <input type="checkbox" checked={!!overrides.dam}
                  onChange={e => setOverrides(p => ({
                    ...p,
                    dam: e.target.checked ? { toplam: 50, aktif: 60 } : null
                  }))}
                /> DAM LEVEL
              </label>
            </legend>
            {overrides.dam && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label>
                  Toplam: %{overrides.dam.toplam}
                  <input type="range" min={0} max={100} value={overrides.dam.toplam}
                    onChange={e => setOverrides(p => ({
                      ...p, dam: { ...p.dam, toplam: +e.target.value }
                    }))}
                    style={{ width: '100%' }}
                  />
                </label>
                <label>
                  Aktif: %{overrides.dam.aktif}
                  <input type="range" min={0} max={100} value={overrides.dam.aktif}
                    onChange={e => setOverrides(p => ({
                      ...p, dam: { ...p.dam, aktif: +e.target.value }
                    }))}
                    style={{ width: '100%' }}
                  />
                </label>
              </div>
            )}
          </fieldset>

          {/* Reset */}
          <button
            onClick={() => setOverrides({ time: null, weather: null, dam: null })}
            style={{
              background: '#333', border: '1px solid #555', color: '#aaa',
              padding: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit',
            }}
          >
            RESET ALL → LIVE
          </button>
        </div>
      )}
    </>
  )
}

// ═══════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════

export default function App() {
  // ── State ──
  const [toplam, setToplam] = useState(0)
  const [aktif, setAktif] = useState(0)
  const [lastUpdate, setLastUpdate] = useState('--:--:--')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [connected, setConnected] = useState(true)
  const [showDamPopup, setShowDamPopup] = useState(false)

  // Weather state
  const [weather, setWeather] = useState({ temp: null, code: null, description: '', wind: null, humidity: null, feelsLike: null })

  // Time state (updates every 30s)
  const [time, setTime] = useState(() => {
    const a = getAnkaraTime()
    return { h: a.getHours(), m: a.getMinutes() }
  })

  // Theme
  const [theme, setTheme] = useState('classic')
  const [themeLoading, setThemeLoading] = useState(false)
  const [gifMode, setGifMode] = useState(false)

  const handleThemeChange = useCallback((newTheme) => {
    if (newTheme === theme) return
    setThemeLoading(true)
    setTheme(newTheme)
  }, [theme])

  // Debug overrides (dev only)
  const [debugOverrides, setDebugOverrides] = useState({ time: null, weather: null, dam: null })

  // ── ASKI Data Fetch ──
  const fetchData = useCallback(async (retries = 3) => {
    try {
      for (let attempt = 0; attempt < retries; attempt++) {
        try {
          const res = await fetch('/api/baraj', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: '{}',
          })
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          const json = await res.json()
          const d = json.d
          if (!d || !d.success) throw new Error('API unsuccessful')
          setToplam(parseFloat(d.BarajDegeri))
          setAktif(parseFloat(d.SonucSu))
          setLastUpdate(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
          setConnected(true)
          setError(false)
          return
        } catch (err) {
          if (attempt < retries - 1) {
            await new Promise(r => setTimeout(r, 2000 * (attempt + 1)))
            continue
          }
          setError(true)
          setConnected(false)
          setTimeout(() => setError(false), 5000)
        }
      }
    } finally {
      setLoading(false)
    }
  }, [])

  // ── Weather Fetch ──
  const fetchWeather = useCallback(async () => {
    try {
      const key = import.meta.env.VITE_WEATHER_API_KEY
      if (!key) return
      // Milli Kütüphane, Çankaya/Ankara — 39.9208°N 32.8541°E
      const res = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?lat=39.9208&lon=32.8541&units=metric&lang=tr&appid=${key}`
      )
      if (!res.ok) return
      const data = await res.json()
      setWeather({
        temp: data.main?.temp ?? null,
        code: data.weather?.[0]?.id ?? null,
        description: data.weather?.[0]?.description ?? '',
        wind: data.wind?.speed ?? null,
        humidity: data.main?.humidity ?? null,
        feelsLike: data.main?.feels_like ?? null,
      })
    } catch {
      // Silently fail — show clear sky
    }
  }, [])

  // ── Effects ──
  useEffect(() => {
    fetchData()
    const id = setInterval(fetchData, 600000) // 10 min — ASKI doesn't update frequently
    return () => clearInterval(id)
  }, [fetchData])

  useEffect(() => {
    fetchWeather()
    const id = setInterval(fetchWeather, 1800000) // 30 min
    return () => clearInterval(id)
  }, [fetchWeather])

  useEffect(() => {
    const tick = () => {
      const a = getAnkaraTime()
      setTime({ h: a.getHours(), m: a.getMinutes() })
    }
    const id = setInterval(tick, 30000)
    return () => clearInterval(id)
  }, [])

  // ── Computed values (with debug overrides) ──
  const effectiveTime = debugOverrides.time || time
  const effectiveWeather = debugOverrides.weather
    ? { temp: debugOverrides.weather.temp, code: debugOverrides.weather.code, description: '', wind: null, humidity: null, feelsLike: null }
    : weather
  const effectiveToplam = debugOverrides.dam ? debugOverrides.dam.toplam : toplam
  const effectiveAktif = debugOverrides.dam ? debugOverrides.dam.aktif : aktif

  const { h, m } = effectiveTime
  const skyColors = getSkyColors(h, m)
  const celestial = getCelestialPosition(h, m)
  const starOpacity = getStarOpacity(h + m / 60)
  const cityBrightness = getCityBrightness(h + m / 60)
  const windowOpacity = getWindowLightOpacity(h + m / 60)
  const lampOpacity = getLampOpacity(h + m / 60)
  const tod = getTimeOfDay(h, m)
  const isNight = tod === 'night' || tod === 'dusk'
  const isDusk = tod === 'dusk' || tod === 'sunset'
  const useNightSkyline = cityBrightness < 0.7
  const weatherCondition = getWeatherCondition(effectiveWeather.code)

  const skyStyle = {
    background: `linear-gradient(180deg, ${skyColors.top} 0%, ${skyColors.bot} 60%, #1a1a1a 100%)`,
  }

  // ── Background image selection — one image at a time ──
  // GIF mode (experimental): always moka.gif, overrides everything
  // Cyberpunk: moka-cyber.png
  // Classic night 18:00→03:00: moka-night.png (lights on)
  // Classic day / sleep: moka.png
  const nightLightsOn = h >= 18 || h < 3
  const bgSrc = gifMode
    ? '/moka.gif'
    : theme === 'cyberpunk'
      ? '/moka-cyber.png'
      : nightLightsOn
        ? '/moka-night.png'
        : '/moka.png'

  const ankaraTimeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`

  return (
    <>
      {/* Loading Screen — shown on initial load and theme switches */}
      <div className={`loading-overlay${(loading || themeLoading) ? '' : ' hide'}`}>
        <div className="loading-pixel">🏔️</div>
        <div className="loading-title">ANKARA BARAJ</div>
        <div className="loading-subtitle">PIXEL ART DASHBOARD v2.0</div>
        <div className="loading-bar"><div className="loading-bar-inner" /></div>
      </div>

      {/* Error Toast */}
      {error && <div className="error-toast">⚠ VERI ALINAMADI! TEKRAR DENENIYOR...</div>}

      {/* ═══ MAIN SCENE ═══ */}
      <div className="ankara-scene" data-theme={theme}>

        {/* 1. Sky */}
        <div className="sky-layer" style={skyStyle} />

        {/* 2. Stars */}
        <div style={{ opacity: starOpacity }}>
          <Stars />
        </div>

        {/* 3. Celestial */}
        <div className="celestial-layer">
          <div className="sun" style={{
            left: celestial.sunX + '%',
            bottom: celestial.sunY + '%',
            opacity: celestial.sunVisible ? 1 : 0,
          }} />
          <div className="moon" style={{
            left: celestial.moonX + '%',
            bottom: celestial.moonY + '%',
            opacity: celestial.moonVisible ? 1 : 0,
          }}>
            <div className="moon-crater" />
            <div className="moon-crater" />
            <div className="moon-crater" />
          </div>
        </div>

        {/* Moon positional light — radial glow following the moon */}
        {celestial.moonVisible && (
          <div className="moon-light" style={{
            position: 'absolute',
            inset: 0,
            zIndex: 4,
            pointerEvents: 'none',
            background: `radial-gradient(ellipse 50% 60% at ${celestial.moonX}% ${100 - celestial.moonY}%, rgba(180, 200, 230, 0.12) 0%, rgba(120, 150, 200, 0.06) 30%, transparent 70%)`,
            transition: 'background 30s linear',
            mixBlendMode: 'screen',
            height: "35%",
          }} />
        )}

        {/* 4. Clouds */}
        <CloudLayer weatherCondition={weatherCondition} />

        {/* ═══ SCENERY SYSTEM — moka.png with transparent reservoir ═══ */}

        {/* 5. Water layer — sits BEHIND the scenery PNG */}
        <SceneryWater
          moonX={celestial.moonX}
          moonVisible={celestial.moonVisible}
        />

        {/* 6. Scenery PNG — full-width Ankara panorama with dam */}
        {/* Transparent areas in the reservoir reveal the water layer behind */}
        <div
          className="scenery-png-layer"
          onClick={() => setShowDamPopup(p => !p)}
        >
          {/* Panorama — swaps between moka.png / moka-night.png / moka-cyber.png */}
          <img
            src={bgSrc}
            alt="Ankara Dam Scenery"
            className="scenery-img"
            style={{ filter: `brightness(${cityBrightness})` }}
            onLoad={() => setThemeLoading(false)}
          />

          {/* Moon light cast on scenery */}
          {celestial.moonVisible && (
            <div style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              background: `radial-gradient(ellipse 40% 50% at ${celestial.moonX}% 30%, rgba(180, 200, 255, 0.08) 0%, transparent 60%)`,
              transition: 'background 30s linear',
              mixBlendMode: 'screen',
            }} />
          )}

          {/* Dam detail popup */}
          {showDamPopup && (
            <DamPopup
              toplam={effectiveToplam} aktif={effectiveAktif}
              connected={connected} lastUpdate={lastUpdate}
            />
          )}
        </div>

        {/* Animated details — birds only (old CSS overlays removed) */}
        <Birds />

        {/* Weather effects */}
        <WeatherEffects condition={weatherCondition} />

        {/* ═══ UI OVERLAYS ═══ */}

        {/* Stats Panel */}
        <StatsPanel
          toplam={effectiveToplam}
          aktif={effectiveAktif}
          weather={effectiveWeather}
          time={effectiveTime}
          connected={connected}
          lastUpdate={lastUpdate}
        />

        {/* LED Billboard */}
        <LEDBillboard
          toplam={effectiveToplam} aktif={effectiveAktif}
          weatherTemp={effectiveWeather.temp}
          connected={connected}
        />

        {/* Theme Selector */}
        <ThemeSelector theme={theme} setTheme={handleThemeChange} gifMode={gifMode} setGifMode={setGifMode} />

        {/* ── FUTURE: new themes — add bgSrc case above, drop PNG in /public ── */}

      </div>

      {/* Debug Panel (dev only) */}
      <DebugPanel overrides={debugOverrides} setOverrides={setDebugOverrides} />
    </>
  )
}
