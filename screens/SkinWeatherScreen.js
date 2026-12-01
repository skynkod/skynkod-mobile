import React, { useCallback, useEffect, useState } from 'react'
import { View, Text, StyleSheet, ActivityIndicator, Pressable, RefreshControl, Linking } from 'react-native'
import * as Location from 'expo-location'
import { Ionicons } from '@expo/vector-icons'
import { Screen, useColors } from '../components/ui'
import FeatureIcon, { GlossyIcon } from '../components/FeatureIcon'
import { GTYPE, GFW, glassCard, LabSection, GlossyFill } from '../components/glossy'
import { skyKind, SKY_LABEL } from '../components/WeatherArt'
import { useLanguage } from '../utils/LanguageContext'
import { useTheme } from '../utils/ThemeContext'
import { useAuth } from '../utils/AuthContext'
import { useSkinProfile } from '../utils/useSkinProfile'
import { getWeatherNow, getForecastWeather } from '../utils/skin-weather'
import { weatherTips, dayLabel } from '../utils/weather-tips'
import { getAirQuality, airLevel, airTip } from '../utils/air-quality'
import { SPACING, RADIUS } from '../utils/theme'

// The skin weather in detail (Lita, 2026-12-02): where she is, the numbers of
// today and the next two days, and every tip the weather calls for.
export default function SkinWeatherScreen({ navigation }) {
  const colors = useColors()
  const { t, language } = useLanguage()
  const fr = language === 'fr'
  // Numbers the way each language writes them: "86 %" and "14 h" in French.
  const pct = n => (fr ? `${n} %` : `${n}%`)
  const hourOf = h => (fr ? `${h} h` : `${h}:00`)
  const weekday = date => { const [y, m, d] = String(date).split('-').map(Number); const s = new Date(y, m - 1, d).toLocaleDateString(fr ? 'fr-FR' : 'en-GB', { weekday: 'long' }); return s.charAt(0).toUpperCase() + s.slice(1) }
  const { coords, updateLocation } = useTheme()
  const [refreshing, setRefreshing] = useState(false)
  const { user } = useAuth()
  const profile = useSkinProfile(user?.id)
  const [now, setNow] = useState(null)
  const [days, setDays] = useState(null)
  const [place, setPlace] = useState(null)
  const [air, setAir] = useState(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    if (!coords?.latitude) return
    setFailed(false)
    getWeatherNow(coords).then(setNow).catch(() => setFailed(true))
    getForecastWeather(coords).then(setDays).catch(() => setFailed(true))
    getAirQuality(coords).then(setAir).catch(() => {})
    Location.reverseGeocodeAsync({ latitude: coords.latitude, longitude: coords.longitude })
      .then(([p]) => setPlace([p?.city || p?.subregion, p?.country].filter(Boolean).join(', ') || null))
      .catch(() => {})
  }, [coords?.latitude, coords?.longitude])
  useEffect(() => { load() }, [load])
  const onRefresh = async () => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 800) }
  // Location refused for good: only the phone settings can turn it back on.
  const enableLocation = async () => {
    const permission = await Location.getForegroundPermissionsAsync().catch(() => null)
    if (permission && !permission.granted && !permission.canAskAgain) return Linking.openSettings()
    updateLocation?.()
  }

  if (!coords?.latitude) {
    return (
      <Screen back title={t('Skin weather')}>
        <View style={[styles.card, { ...glassCard(colors), borderColor: colors.border }]}>
          <View style={[styles.sunBubble, { backgroundColor: colors.primarySoft, width: 52, height: 52 }]}><FeatureIcon name="partly-sunny-outline" size={28} color={colors.primary} /></View>
          <Text style={[GTYPE.body, { color: colors.text, marginTop: SPACING.sm, lineHeight: 21 }]}>{t('Turn on your location to see the weather where you are and what your skin needs today.')}</Text>
          <Pressable onPress={enableLocation} style={[styles.button, { backgroundColor: colors.primary, overflow: 'hidden' }]}><GlossyFill />
            <Ionicons name="location-outline" size={16} color={colors.onPrimary} />
            <Text style={[GTYPE.bodyStrong, { color: colors.onPrimary }]}>{t('Turn on local weather')}</Text>
          </Pressable>
        </View>
      </Screen>
    )
  }

  const today = days?.[0]
  const kind = now ? skyKind(now.code, now.isDay) : today ? skyKind(today.code) : 'cloudy'
  const air_ = airTip(air)
  const tips = [...weatherTips(today, profile).slice(0, 1), ...(air_ ? [{ ...air_, params: { ...air_.params, level: t(air_.params.level) } }] : []), ...weatherTips(today, profile).slice(1)].map(tip => ({ ...tip, params: tip.params?.hour != null ? { ...tip.params, hour: hourOf(tip.params.hour) } : tip.params }))

  return (
    <Screen back title={t('Skin weather')} subtitle={place || undefined} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      {!now && !days && !failed ? <ActivityIndicator color={colors.primary} style={{ marginTop: SPACING.xl }} /> : null}
      {failed && !now && !days ? (
        <Pressable onPress={load} style={[styles.card, { ...glassCard(colors), borderColor: colors.border }]}>
          <Text style={[GTYPE.body, { color: colors.text }]}>{t('Couldn’t load the weather. Tap to try again.')}</Text>
        </Pressable>
      ) : null}

      {now || today ? (
        <View style={[styles.card, { ...glassCard(colors), borderColor: colors.border }]}>
          <View style={styles.nowRow}>
            <View style={[styles.sunBubble, { backgroundColor: colors.primarySoft, width: 60, height: 60 }]}><FeatureIcon name="partly-sunny-outline" size={32} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.temp, { color: colors.text }]}>{now ? now.temp : Math.round(today.tempMax)}°</Text>
              <Text style={[GTYPE.caption, { color: colors.primary }]}>{t(SKY_LABEL[kind])}</Text>
              {place ? <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 2 }]}><Ionicons name="location-outline" size={12} /> {place}</Text> : null}
            </View>
          </View>
          <View style={styles.grid}>
            {[
              ['sunny-outline', t('UV now'), now ? `${now.uv}` : '–'],
              ['sunny-outline', t('UV max today'), today ? `${Math.round(today.uvMax)}${today.uvPeakHour != null && Math.round(today.uvMax) >= 1 ? ` · ${hourOf(today.uvPeakHour)}` : ''}` : '–'],
              ['thermometer-outline', t('Max today'), today ? `${Math.round(today.tempMax)}°` : '–'],
              ['water-outline', t('Humidity now'), now ? pct(now.humidity) : '–'],
              ['leaf-outline', t('Driest air today'), today ? pct(Math.round(today.humidityMin)) : '–'],
              ['flag-outline', t('Wind'), today ? `${Math.round(today.windMax)} km/h` : '–'],
              ...(air ? [['cloudy-outline', t('Air quality'), `${t(airLevel(air.aqi).label)} · ${air.aqi}`]] : []),
            ].map(([icon, label, value]) => (
              <View key={label} style={[styles.cell, { backgroundColor: colors.primarySoft }]}>
                <FeatureIcon name={icon} size={15} color={colors.primary} />
                <Text style={[GTYPE.caption, { color: colors.textSecondary }]}>{label}</Text>
                <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{value}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {tips.length ? (
        <>
          <LabSection style={[styles.section, { color: colors.muted }]}>{t('What your skin needs today')}</LabSection>
          {tips.map(tip => (
            <View key={tip.title} style={[styles.tip, { ...glassCard(colors), borderColor: colors.border }]}>
              <FeatureIcon name={tip.icon} size={18} color={colors.primary} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t(tip.title, tip.params)}</Text>
                <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 3, lineHeight: 19 }]}>{t(tip.text, tip.params)}</Text>
              </View>
            </View>
          ))}
        </>
      ) : null}

      {days?.length > 1 ? (
        <>
          <LabSection style={[styles.section, { color: colors.muted }]}>{t('The next days')}</LabSection>
          <View style={styles.days}>
            {days.slice(0, 3).map((d, i) => (
              <View key={d.date} style={[styles.day, { ...glassCard(colors), borderColor: colors.border }]}>
                <Text style={[GTYPE.caption, { color: colors.primary, ...GFW('700') }]}>{dayLabel(i) ? t(dayLabel(i)) : weekday(d.date)}</Text>
                <Text style={[GTYPE.bodyStrong, { color: colors.text, marginTop: 4 }]}>{Math.round(d.tempMax)}°</Text>
                <Text style={[GTYPE.caption, { color: colors.textSecondary }]}>{t(SKY_LABEL[skyKind(d.code)])}</Text>
                <Text style={[GTYPE.caption, { color: colors.textSecondary }]}>UV {Math.round(d.uvMax)}</Text>
                <Text style={[GTYPE.caption, { color: colors.textSecondary }]}>{t('Air {n}%', { n: Math.round(d.humidityMean) })}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <Text style={[GTYPE.caption, { color: colors.muted, marginTop: SPACING.lg, lineHeight: 17 }]}>{t('Weather and air quality from Open-Meteo, for your approximate location.')}</Text>
    </Screen>
  )
}

const styles = StyleSheet.create({
  sunBubble: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: RADIUS.lg ?? 20, padding: SPACING.lg, marginTop: SPACING.md },
  nowRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  temp: { fontSize: 40, ...GFW('700'), letterSpacing: -1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginTop: SPACING.lg },
  cell: { width: '48%', flexGrow: 1, borderRadius: 14, padding: SPACING.md, gap: 2 },
  section: { marginTop: SPACING.xl, marginBottom: SPACING.sm },
  tip: { flexDirection: 'row', gap: SPACING.md, borderWidth: 1, borderRadius: 16, padding: SPACING.md, marginBottom: SPACING.sm },
  days: { flexDirection: 'row', gap: SPACING.sm },
  day: { flex: 1, borderWidth: 1, borderRadius: 16, padding: SPACING.md, alignItems: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 999, paddingVertical: 14, marginTop: SPACING.lg },
})
