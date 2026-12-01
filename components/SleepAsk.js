import React, { useEffect, useState } from 'react'
import { View, Text, Pressable, Modal, StyleSheet } from 'react-native'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { KodaFace } from './Koda'
import { glassCard, GTYPE, GFW } from './glossy'
import { useColors } from './ui'
import { useT } from '../utils/LanguageContext'
import { SPACING } from '../utils/theme'
import { SLEEP_QUALITY, SLEEP_HOURS } from '../utils/journal-day'
import { isShortNight, shortNightTips } from '../utils/daily-tips'

// "How did you sleep?" the first time she opens the app in the morning (Lita, 2026-12-01).
// Two taps, never blocking ("Later" closes it for the day). After a short night,
// her three tips for a fresher face come right away.
export default function SleepAsk({ visible, entry, onPick, onClose, eyePatches = false }) {
  const colors = useColors()
  const t = useT()
  const [tips, setTips] = useState(false)
  const quality = entry?.sleep_quality || null
  const hours = entry?.sleep_hours != null ? Number(entry.sleep_hours) : null
  const answered = quality && hours != null

  // A new morning starts on the question again.
  useEffect(() => { if (!visible) setTips(false) }, [visible])
  // Both answered: a short night shows the tips, a good one closes by itself.
  useEffect(() => {
    if (!visible || !answered || tips) return undefined
    if (isShortNight(hours, quality)) { setTips(true); return undefined }
    const timer = setTimeout(onClose, 700)
    return () => clearTimeout(timer)
  }, [visible, answered, hours, quality])

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.back, { backgroundColor: 'rgba(30,26,29,0.45)' }]}>
        <View style={[styles.sheet, { ...glassCard(colors), backgroundColor: colors.solid || colors.bg, borderColor: colors.border }]}>
          <KodaFace mood={tips ? 'calm' : 'happy'} size={56} float />
          {tips ? (
            <>
              <Text style={[GTYPE.subheading, { color: colors.text, textAlign: 'center', marginTop: SPACING.md }]}>{t('Short night: your tips for this morning')}</Text>
              <View style={{ alignSelf: 'stretch', gap: SPACING.md, marginTop: SPACING.lg }}>
                {shortNightTips({ eyePatches }).map(tip => (
                  <View key={tip} style={[styles.tip, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[GTYPE.caption, { color: colors.text, lineHeight: 19 }]}>{t(tip)}</Text>
                  </View>
                ))}
              </View>
              <Pressable onPress={onClose} style={[styles.button, { backgroundColor: colors.primary }]} accessibilityRole="button">
                <Text style={[GTYPE.bodyStrong, { color: colors.onPrimary }]}>{t('Got it')}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={[GTYPE.subheading, { color: colors.text, textAlign: 'center', marginTop: SPACING.md }]}>{t('Good morning! How did you sleep?')}</Text>
              <View style={[styles.row, { marginTop: SPACING.lg }]}>
                {SLEEP_QUALITY.map(q => {
                  const on = quality === q.value
                  return (
                    <Pressable key={q.value} onPress={() => onPick({ quality: q.value })} accessibilityState={{ selected: on }}
                      style={[styles.chip, { backgroundColor: on ? colors.primary : colors.primarySoft }]}>
                      <MaterialCommunityIcons name={q.icon} size={18} color={on ? colors.onPrimary : colors.primary} />
                      <Text style={[GTYPE.caption, { color: on ? colors.onPrimary : colors.primary, ...GFW('700') }]}>{t(q.label)}</Text>
                    </Pressable>
                  )
                })}
              </View>
              <Text style={[GTYPE.caption, { color: colors.muted, marginTop: SPACING.lg }]}>{t('How many hours?')}</Text>
              <View style={[styles.row, { marginTop: SPACING.sm }]}>
                {SLEEP_HOURS.map(h => {
                  const on = hours === h
                  return (
                    <Pressable key={h} onPress={() => onPick({ hours: h })} accessibilityState={{ selected: on }}
                      style={[styles.chip, { backgroundColor: on ? colors.primary : colors.primarySoft }]}>
                      <Text style={[GTYPE.caption, { color: on ? colors.onPrimary : colors.primary, ...GFW('700') }]}>{h === 4 ? '≤4' : h === 9 ? '9+' : h}</Text>
                    </Pressable>
                  )
                })}
              </View>
              {answered ? (
                <Text style={[GTYPE.caption, { color: colors.primary, marginTop: SPACING.lg, ...GFW('700') }]}>{t('Thanks, have a good day')}</Text>
              ) : (
                <Pressable onPress={onClose} hitSlop={10} style={{ marginTop: SPACING.lg }} accessibilityRole="button">
                  <Text style={[GTYPE.caption, { color: colors.muted, ...GFW('700') }]}>{t('Later')}</Text>
                </Pressable>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'center', padding: SPACING.xl },
  sheet: { borderRadius: 28, borderWidth: 1, padding: SPACING.xl, alignItems: 'center' },
  row: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  chip: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8 },
  tip: { borderRadius: 16, padding: SPACING.md },
  button: { marginTop: SPACING.xl, alignSelf: 'stretch', minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
})
