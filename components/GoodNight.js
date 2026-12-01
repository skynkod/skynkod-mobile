import React, { useEffect, useRef } from 'react'
import { View, Text, Pressable, Animated, Easing, StyleSheet, Dimensions } from 'react-native'
import { KodaFace } from './Koda'
import { glassCard, GTYPE, GFW } from './glossy'
import { useColors } from './ui'
import { useT } from '../utils/LanguageContext'
import { SPACING } from '../utils/theme'

// Bedtime (Lita, 2026-12-01): once the evening routine is done, Home's first screen
// is a calm "Good night" with Koda asleep and little z's floating up; the rest of
// Home stays below, a scroll away, until sunrise.

// One "z" rising and fading, again and again, each one a little later.
function Zed({ delay, size, left, color }) {
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(v, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]))
    loop.start()
    return () => loop.stop()
  }, [])
  const opacity = v.interpolate({ inputRange: [0, 0.2, 0.75, 1], outputRange: [0, 0.9, 0.6, 0] })
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, -46] })
  const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [0, 10] })
  return (
    <Animated.Text style={{ position: 'absolute', left, top: 0, color, fontSize: size, ...GFW('700'), opacity, transform: [{ translateY }, { translateX }] }}>z</Animated.Text>
  )
}

export default function GoodNight({ onSeeRoutine }) {
  const colors = useColors()
  const t = useT()
  return (
    <View style={[styles.card, { ...glassCard(colors), borderColor: colors.border, minHeight: Dimensions.get('window').height * 0.6 }]}>
      <Text style={[GTYPE.overline, { color: colors.primary }]}>{t('Good night').toUpperCase()}</Text>
      <View style={styles.koda}>
        <KodaFace mood="calm" size={112} float />
        <View style={styles.zeds} pointerEvents="none">
          <Zed delay={0} size={16} left={0} color={colors.primary} />
          <Zed delay={800} size={21} left={14} color={colors.primary} />
          <Zed delay={1600} size={27} left={30} color={colors.primary} />
        </View>
      </View>
      <Text style={[GTYPE.subheading, { color: colors.text, textAlign: 'center' }]}>{t('Routine done. Your skin repairs itself while you sleep.')}</Text>
      <Text style={[GTYPE.caption, { color: colors.muted, textAlign: 'center', marginTop: SPACING.sm }]}>{t('Tomorrow morning, tell me how you slept.')}</Text>
      {onSeeRoutine ? (
        <Pressable onPress={onSeeRoutine} hitSlop={8} style={{ marginTop: SPACING.lg }} accessibilityRole="button">
          <Text style={[GTYPE.caption, { color: colors.primary, ...GFW('700') }]}>{t('See my routine')} ›</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { marginTop: SPACING.xl, borderRadius: 28, borderWidth: 1, padding: SPACING.xl, alignItems: 'center', justifyContent: 'center' },
  koda: { marginVertical: SPACING.lg, alignItems: 'center', justifyContent: 'center' },
  zeds: { position: 'absolute', right: -34, top: 6, width: 50, height: 40 },
})
