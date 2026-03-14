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

function getCityBrightness(h) {
  if (h >= 8 && h < 17) return 1
  if (h >= 17 && h < 19) return lerp(1, 0.4, (h - 17) / 2)
  if (h >= 5 && h < 8) return lerp(0.4, 1, (h - 5) / 3)
  return 0.4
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
  const count = condition === 'drizzle' ? 40 : 80
  const drops = useMemo(() =>
    Array.from({ length: count }, (_, i) => ({
      key: i,
      left: Math.random() * 100 + '%',
      height: 8 + Math.random() * 16 + 'px',
      duration: 0.4 + Math.random() * 0.6 + 's',
      delay: Math.random() * 2 + 's',
    })), [count]
  )
  return (
    <>
      <div className="weather-rain">
        {drops.map(d => (
          <div key={d.key} className="raindrop" style={{
            left: d.left, height: d.height,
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
    Array.from({ length: 50 }, (_, i) => ({
      key: i,
      left: Math.random() * 100 + '%',
      size: 2 + Math.random() * 3 + 'px',
      duration: 4 + Math.random() * 6 + 's',
      delay: Math.random() * 4 + 's',
    })), []
  )
  return (
    <div className="weather-snow">
      {flakes.map(f => (
        <div key={f.key} className="snowflake" style={{
          left: f.left, width: f.size, height: f.size,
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
  const [weather, setWeather] = useState({ temp: null, code: null, description: '' })

  // Time state (updates every 30s)
  const [time, setTime] = useState(() => {
    const a = getAnkaraTime()
    return { h: a.getHours(), m: a.getMinutes() }
  })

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
      const res = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?q=Ankara,TR&units=metric&lang=tr&appid=${key}`
      )
      if (!res.ok) return
      const data = await res.json()
      setWeather({
        temp: data.main?.temp ?? null,
        code: data.weather?.[0]?.id ?? null,
        description: data.weather?.[0]?.description ?? '',
      })
    } catch {
      // Silently fail — show clear sky
    }
  }, [])

  // ── Effects ──
  useEffect(() => {
    fetchData()
    const id = setInterval(fetchData, 60000)
    return () => clearInterval(id)
  }, [fetchData])

  useEffect(() => {
    fetchWeather()
    const id = setInterval(fetchWeather, 600000) // 10 min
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

  // ── Computed values ──
  const { h, m } = time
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
  const weatherCondition = getWeatherCondition(weather.code)

  const skyStyle = {
    background: `linear-gradient(180deg, ${skyColors.top} 0%, ${skyColors.bot} 60%, #1a1a1a 100%)`,
  }

  const ankaraTimeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`

  return (
    <>
      {/* Loading Screen */}
      <div className={`loading-overlay${loading ? '' : ' hide'}`}>
        <div className="loading-pixel">🏔️</div>
        <div className="loading-title">ANKARA BARAJ</div>
        <div className="loading-subtitle">PIXEL ART DASHBOARD v2.0</div>
        <div className="loading-bar"><div className="loading-bar-inner" /></div>
      </div>

      {/* Error Toast */}
      {error && <div className="error-toast">⚠ VERI ALINAMADI! TEKRAR DENENIYOR...</div>}

      {/* ═══ MAIN SCENE ═══ */}
      <div className="ankara-scene">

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
          <img
            src="/moka.png"
            alt="Ankara Dam Scenery"
            className="scenery-img"
            style={{ filter: `brightness(${cityBrightness})` }}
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
              toplam={toplam} aktif={aktif}
              connected={connected} lastUpdate={lastUpdate}
            />
          )}
        </div>

        {/* Animated details — birds only (old CSS overlays removed) */}
        <Birds />

        {/* Weather effects */}
        <WeatherEffects condition={weatherCondition} />

        {/* ═══ UI OVERLAYS ═══ */}

        {/* Status badge */}
        <div className="status-badge">
          <div className="status-dot" style={{ background: connected ? '#2ecc71' : '#e74c3c' }} />
          <span>{connected ? 'CANLI' : 'KOPUK'}</span>
        </div>

        {/* Weather widget */}
        <div className="weather-widget">
          <span className="weather-icon-pixel">{getWeatherEmoji(weather.code)}</span>
          <span className="weather-temp">
            {weather.temp !== null ? `${Math.round(weather.temp)}°` : '--°'}
          </span>
          <span className="weather-time">{ankaraTimeStr}</span>
        </div>

        {/* LED Billboard */}
        <LEDBillboard
          toplam={toplam} aktif={aktif}
          weatherTemp={weather.temp}
          connected={connected}
        />

        {/* Attribution */}
        <div className="attribution">
          VERI: <a href="https://aski.gov.tr" target="_blank" rel="noopener noreferrer">ASKI.GOV.TR</a>
          <br />BARA.JS v2.0
        </div>

      </div>
    </>
  )
}
