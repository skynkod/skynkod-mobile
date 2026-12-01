// Air quality on the skin weather page (Lita, 2026-12-02: "Pollution de l'air").
// Open-Meteo's free air-quality service, European AQI (0 = clean, 100+ = extremely poor).
// Fine particles and ozone stick to the skin, dull it and can irritate it.
import AsyncStorage from '@react-native-async-storage/async-storage'

const KEY = 'skynkod_air_quality_v1'

export const getAirQuality = async (coords) => {
  if (!coords?.latitude) return null
  const where = `${coords.latitude},${coords.longitude}`
  try {
    const cached = JSON.parse((await AsyncStorage.getItem(KEY)) || 'null')
    if (cached?.where === where && Date.now() - cached.at < 60 * 60000) return cached
  } catch {}
  const res = await fetch('https://air-quality-api.open-meteo.com/v1/air-quality'
    + `?latitude=${coords.latitude}&longitude=${coords.longitude}`
    + '&current=european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide&timezone=auto')
  if (!res.ok) throw new Error(`air ${res.status}`)
  const c = (await res.json()).current || {}
  if (c.european_aqi == null) return null
  const fresh = { where, at: Date.now(), aqi: Math.round(c.european_aqi), pm25: c.pm2_5, pm10: c.pm10, ozone: c.ozone, no2: c.nitrogen_dioxide }
  AsyncStorage.setItem(KEY, JSON.stringify(fresh)).catch(() => {})
  return fresh
}

// European AQI bands.
export const airLevel = (aqi) => {
  if (aqi == null) return null
  if (aqi <= 20) return { id: 'good', label: 'Clean' }
  if (aqi <= 40) return { id: 'fair', label: 'Fair' }
  if (aqi <= 60) return { id: 'moderate', label: 'Moderate' }
  if (aqi <= 80) return { id: 'poor', label: 'Poor' }
  if (aqi <= 100) return { id: 'verypoor', label: 'Very poor' }
  return { id: 'extreme', label: 'Extremely poor' }
}

// The skin tip that goes with it.
export const airTip = (air) => {
  const level = airLevel(air?.aqi)
  if (!level) return null
  const base = { icon: 'cloudy-outline', title: 'Air quality: {level} ({aqi})', params: { level: level.label, aqi: air.aqi } }
  if (level.id === 'good' || level.id === 'fair') return { ...base, text: 'Clean air today: nothing special for your skin.' }
  if (level.id === 'moderate') return { ...base, text: 'Some pollution in the air. Cleanse your face well tonight to remove particles, and an antioxidant serum (vitamin C) in the morning helps protect your skin.' }
  return { ...base, text: 'Polluted air today: particles stick to your skin, dull it and can irritate it. In the morning an antioxidant serum (vitamin C, niacinamide) under your sunscreen; tonight a thorough cleanse, twice if you wore makeup or sunscreen, and a soothing cream.' }
}
