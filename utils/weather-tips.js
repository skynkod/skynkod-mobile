// The detailed skin weather page (Lita, 2026-12-02: "une page météo plus détaillée,
// avec l'emplacement, plus de détails, des tips"): every tip today's weather calls
// for, most important first. Only the forecast numbers, nothing guessed.

const RAIN = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]

// day: one day from getForecastWeather; profile: her skin profile (skin_type).
export const weatherTips = (day, profile) => {
  if (!day) return []
  const type = profile?.skin_type
  const dryThreshold = type === 'Dry' || type === 'Sensitive' ? 40 : 30
  const uv = Math.round(day.uvMax ?? 0)
  const t = Math.round(day.tempMax ?? 20)
  const hMin = Math.round(day.humidityMin ?? 50)
  const hMean = Math.round(day.humidityMean ?? 50)
  const wind = Math.round(day.windMax ?? 0)
  const tips = []

  // Sun first: it matters every day.
  if (uv >= 8) tips.push({ icon: 'sunny-outline', title: 'Very strong UV ({uv})', text: 'SPF 50 in the morning, again around {hour}, and shade between noon and 4 pm. A hat and sunglasses protect the thin skin around your eyes.', params: { uv, hour: `${day.uvPeakHour}:00` } })
  else if (uv >= 5) tips.push({ icon: 'partly-sunny-outline', title: 'Strong UV ({uv})', text: 'SPF 30 or more in the morning. Outside for a while? Reapply every 2 hours, the strongest sun is around {hour}.', params: { uv, hour: `${day.uvPeakHour}:00` } })
  else tips.push({ icon: 'cloud-outline', title: 'Low UV ({uv})', text: 'UV still goes through clouds and windows: keep your sunscreen in the morning.', params: { uv } })

  // Air: dry or humid.
  if (hMin <= dryThreshold) tips.push({ icon: 'leaf-outline', title: 'Dry air (down to {h}%)', text: 'Your skin can lose water and feel tight. A hydrating serum on damp skin, a slightly richer cream, and a lip balm.', params: { h: hMin } })
  else if (hMean >= 70 && t <= 12) tips.push({ icon: 'water-outline', title: 'Humid air ({h}%)', text: 'The damp air keeps some water in your skin, but the cold still dries it: keep your usual cream, no need for a lighter one.', params: { h: hMean } })
  else if (hMean >= 70) tips.push({ icon: 'water-outline', title: 'Humid air ({h}%)', text: type === 'Dry' ? 'Humid air helps your skin: your usual cream is enough.' : 'A lighter gel cream is enough today, and cleanse well tonight.', params: { h: hMean } })
  else tips.push({ icon: 'water-outline', title: 'Comfortable air ({h}%)', text: 'Your usual moisturizer is right for today.', params: { h: hMean } })

  // Heat or cold.
  if (t >= 33) tips.push({ icon: 'thermometer-outline', title: 'Heat, up to {t}°', text: 'Light textures, a sunscreen that doesn’t feel heavy, and reapply after sweating. Cleanse well tonight: sweat and sunscreen build up.', params: { t } })
  else if (t <= 10) tips.push({ icon: 'snow-outline', title: 'Cold, {t}° at most', text: 'Cold and indoor heating dry the skin: a richer cream, and protect your cheeks and lips. Lukewarm water, never hot.', params: { t } })

  // Wind.
  if (wind >= 30) tips.push({ icon: 'flag-outline', title: 'Strong wind (up to {w} km/h)', text: 'Wind dries and irritates: a richer cream on your cheeks, and a lip balm. No scrub or strong acid tonight if your skin stings.', params: { w: wind } })

  // Rain.
  if (RAIN.includes(day.code)) tips.push({ icon: 'rainy-outline', title: 'Rain', text: 'Humid air is kind to your skin, but keep your sunscreen: UV goes through clouds.' })

  return tips
}

// The 3 days ahead, in a few words each.
export const dayLabel = (index) => (index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : 'In 2 days')
