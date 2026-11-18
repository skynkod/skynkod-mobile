import React, { useEffect, useRef } from 'react'
import { View, Text, Image, Pressable, StyleSheet, Animated, Easing } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter'
import { useTheme, ThemeContext } from '../utils/ThemeContext'
import { TYPE, LIGHT_COLORS, DARK_COLORS, setLiveGlossy } from '../utils/theme'

// The glossy universe of the sign-up, for the screens inside the app (audit
// 2026-10-28; Lita: one model screen first, then the others). Pink glass by day,
// a deep plum version at night (Lita, 2026-10-28). Backgrounds are images, not
// SVG gradients: they render the same on every phone.

const BG = { day: require('../assets/onboarding/bg.jpg'), night: require('../assets/onboarding/bg-night.jpg') }
const BTN = require('../assets/onboarding/btn.png')
// The lab dot grid of skynkod.com (Lita, 2026-11-18): a 1px dot of the charter primary every 28 points.
const DOTS = require('../assets/glossy/dots.png')

// Every colour comes from the charter, utils/theme.js (Lita, 2026-11-06).
const fromCharter = (c, shadow) => ({ ink: c.text, soft: c.textSecondary, mute: c.muted, mauve: c.primary, mauve2: c.accent, line: c.border, bg: c.bg, glass: c.glass, glassLine: c.glassLine, glassOn: c.glassOn, icon: c.primary, iconBg: c.glassIcon, shadow })
// By day the glass casts a soft mauve shadow (the logo mauve), at night a dark one.
export const GLOSS = { day: fromCharter(LIGHT_COLORS, LIGHT_COLORS.accent), night: fromCharter(DARK_COLORS, DARK_COLORS.shadow) }

// Colours and Inter for the time of day the app shows.
export const useGlossy = () => {
  const { isDark } = useTheme()
  const [loaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold })
  const F = loaded
    ? { r: { fontFamily: 'Inter_400Regular' }, m: { fontFamily: 'Inter_500Medium' }, s: { fontFamily: 'Inter_600SemiBold' }, b: { fontFamily: 'Inter_700Bold' } }
    : { r: {}, m: { fontWeight: '500' }, s: { fontWeight: '600' }, b: { fontWeight: '700' } }
  return { C: isDark ? GLOSS.night : GLOSS.day, night: !!isDark, F }
}

export const GlossyBackdrop = ({ night }) => (
  <>
    <Image source={night ? BG.night : BG.day} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} resizeMode="cover" />
    <Image source={DOTS} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: night ? 0.6 : 1 }]} resizeMode="repeat" />
  </>
)

// A section title as on a lab sheet (Lita, 2026-11-18): the title, then a fine rule running to the edge
// with a small + at its end. Same text style as before; the rule takes the title's colour, faded.
export function LabSection({ style, children, ...props }) {
  const flat = StyleSheet.flatten(style) || {}
  const { marginTop, marginBottom, marginVertical, margin, color, ...text } = flat
  const box = { marginTop: marginTop ?? marginVertical ?? margin, marginBottom: marginBottom ?? marginVertical ?? margin }
  const tone = color || LIGHT_COLORS.muted
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, box]}>
      <Text {...props} style={[text, { color: tone, flexShrink: 1 }]}>{children}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: tone, opacity: 0.28 }} />
      <Text style={{ color: tone, opacity: 0.55, fontSize: 13, lineHeight: 14, marginLeft: -6 }}>+</Text>
    </View>
  )
}

// Notches every 10 % laid over any progress track, so every bar reads like a ruler (Lita, 2026-11-18).
// Put it as the last child of the track.
export const RulerTicks = ({ color = 'rgba(255,255,255,0.8)' }) => (
  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {Array.from({ length: 9 }, (_, i) => (
      <View key={i} style={{ position: 'absolute', left: `${(i + 1) * 10}%`, top: 0, bottom: 0, width: 1.5, marginLeft: -0.75, backgroundColor: color }} />
    ))}
  </View>
)

// The lab loader (Lita, 2026-11-18): a fine line with a bright segment sweeping it, like on skynkod.com,
// and the label in small spaced capitals, instead of a spinning wheel.
export function LabLoader({ label, color = LIGHT_COLORS.primary, textColor = LIGHT_COLORS.muted, width = 140 }) {
  const run = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(run, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }))
    loop.start()
    return () => loop.stop()
  }, [run])
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={{ alignItems: 'center', gap: 12 }}>
      <View style={{ width, height: 2, borderRadius: 2, backgroundColor: LIGHT_COLORS.accent, opacity: 0.9, overflow: 'hidden' }}>
        <Animated.View style={{ width: width * 0.32, height: 2, borderRadius: 2, backgroundColor: color, transform: [{ translateX: run.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.32, width] }) }] }} />
      </View>
      {label ? <Text style={{ ...GFW(600), fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase', color: textColor, fontVariant: ['tabular-nums'] }}>{label}</Text> : null}
    </View>
  )
}

// A glass card.
export const Glass = ({ C, night, style, children }) => (
  <View style={[{
    backgroundColor: C.glass, borderWidth: 1.5, borderColor: C.glassLine, borderRadius: 18,
    shadowColor: C.shadow, shadowOpacity: night ? 0.35 : 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  }, style]}>
    {children}
  </View>
)

// The glossy button of the sign-up.
export const GlossyButton = ({ title, onPress, disabled, loading, icon = 'arrow-forward', F }) => (
  <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button"
    style={({ pressed }) => [styles.btn, { opacity: disabled || loading ? 0.55 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
    {/* Pinned in a full-size layer over the charter mauve, like GlossyFill: alone, the
        image could shrink to a thin strip (white Premium button, audit 2026-11-09). */}
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: LIGHT_COLORS.primary, borderRadius: 26, overflow: 'hidden' }]}>
      <Image source={BTN} style={StyleSheet.absoluteFill} resizeMode="stretch" />
    </View>
    <Text style={[F?.s, styles.btnText]}>{loading ? '…' : title}</Text>
    {icon ? <Ionicons name={icon} size={18} color="#fff" style={styles.btnArrow} /> : null}
  </Pressable>
)

// The glossy backdrop for a page that doesn't use <Screen> (Home, Rekod, Dekod…).
// Its container keeps a solid colour (colors.solid) so the screen below never shows.
export const PageBackdrop = () => {
  const theme = useTheme()
  return theme.glossy ? <GlossyBackdrop night={theme.isDark} /> : null
}

// The glass of the sign-up for any card drawn by a screen (Lita, 2026-11-06):
// see-through white, a white edge and a soft shadow. `colors` from useColors().
export const glassCard = colors => ({
  backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.border,
  shadowColor: colors.shadow, shadowOpacity: 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3,
})
// An icon sitting in a round glass bubble.
export const glassBubble = colors => ({
  borderWidth: 1.5, borderColor: colors.border, borderRadius: 999,
  shadowColor: colors.shadow, shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 2,
})
// The shine of the sign-up's button, laid inside any main button (its style gets overflow hidden).
export const GlossyFill = () => {
  const theme = useTheme()
  if (!theme.glossy) return null
  // On iPhone a percentage size let the image cover only part of the button (a pink
  // band next to the mauve one): it is pinned to the four edges instead, over the
  // charter mauve so no other colour can show.
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: LIGHT_COLORS.primary }]}>
      <Image source={BTN} style={StyleSheet.absoluteFill} resizeMode="stretch" />
    </View>
  )
}

// A round glass icon.
export const GlassIcon = ({ C, size = 40, children }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.iconBg, borderWidth: 1, borderColor: C.glassLine, alignItems: 'center', justifyContent: 'center' }}>
    {children}
  </View>
)

const styles = StyleSheet.create({
  btn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', shadowColor: LIGHT_COLORS.shadow, shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  btnText: { color: '#fff', fontSize: 16 },
  btnArrow: { position: 'absolute', right: 22 },
})

// Inter by weight: one family per weight (iOS ignores fontWeight on these fonts).
const FAMILY = { 400: 'Inter_400Regular', normal: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold', 800: 'Inter_700Bold', 900: 'Inter_700Bold', bold: 'Inter_700Bold' }
export const GFW = w => ({ fontFamily: FAMILY[w] || FAMILY[400] })
// The app's type scale, in Inter.
// Figures of equal width everywhere, like on an instrument, and the small capitals spaced a little wider (the lab look, 2026-11-18).
export const GTYPE = Object.fromEntries(Object.entries(TYPE).map(([k, { fontWeight, ...rest }]) => [k, { ...rest, ...GFW(fontWeight), fontVariant: ['tabular-nums'], ...(k === 'overline' ? { letterSpacing: 1.6 } : null) }]))

// Wraps a screen in the glossy universe: the shared components (Screen, Card,
// Button, Input…) read these colours and draw glass, the photo-like backdrop
// and the glossy button. The screen's own content stays as it is.
export const GlossyScope = ({ children }) => {
  const base = useTheme()
  const [loaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold })
  const C = base.isDark ? GLOSS.night : GLOSS.day
  const colors = {
    ...base.colors,
    bg: 'transparent',
    surface: base.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.55)',
    card: C.glass,
    border: C.glassLine,
    primary: base.isDark ? C.mauve : C.mauve2,
    primarySoft: C.glassOn,
    text: C.ink,
    textSecondary: C.soft,
    muted: C.mute,
    solid: C.bg,
    shadow: C.shadow,
    // Text on the glossy mauve buttons stays white, by night too.
    onPrimary: LIGHT_COLORS.onPrimary,
  }
  setLiveGlossy(colors)
  if (!loaded) return <View style={{ flex: 1, backgroundColor: C.bg }} />
  return <ThemeContext.Provider value={{ ...base, colors, glossy: true, gloss: C }}>{children}</ThemeContext.Provider>
}
