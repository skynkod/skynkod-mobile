import React from 'react'
import { View, Text, StyleSheet, Pressable } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Screen, useColors } from '../components/ui'
import FeatureIcon from '../components/FeatureIcon'
import { GTYPE, GFW, glassCard, LabSection } from '../components/glossy'
import { useT } from '../utils/LanguageContext'
import { SPACING } from '../utils/theme'

// "Your environment changed" in full (Lita, 2026-12-02: "une page spéciale en rapport
// avec le changement d'environnement, explication et conseil"): why a new climate
// changes the skin, what to change morning and evening, and how long it lasts.
const WHY = {
  hotter: { icon: 'thermometer-outline', title: 'It’s hotter here', text: 'Heat makes the skin produce more sebum and sweat. Rich creams can feel heavy and clog pores, and sunscreen melts faster.' },
  colder: { icon: 'snow-outline', title: 'It’s colder here', text: 'Cold air and indoor heating pull water out of the skin. The barrier weakens: tightness, redness and chapped lips come faster.' },
  humid: { icon: 'water-outline', title: 'The air is more humid', text: 'Humid air keeps the skin hydrated, so it needs less cream. Oily skin can shine more and break out more easily.' },
  dry: { icon: 'leaf-outline', title: 'The air is drier', text: 'Dry air takes water from the skin all day. It can feel tight, flake, or react to products it usually tolerates.' },
  sunnier: { icon: 'sunny-outline', title: 'The sun is stronger', text: 'More UV means more risk of sunburn, dark spots and redness, especially with retinoids or acids in your routine.' },
}

const ALWAYS = [
  'Give your skin about a week to adapt: no new product during the first days.',
  'Keep your routine simple: cleanser, moisturizer, sunscreen.',
  'Drink water regularly, especially on the plane and in the heat.',
  'Back home, go back to your usual routine little by little.',
]

export default function EnvironmentScreen({ navigation, route }) {
  const colors = useColors()
  const t = useT()
  const env = route?.params?.environment

  if (!env || env.kind === 'back') {
    return (
      <Screen back title={t('Your environment')}>
        <View style={[styles.card, { ...glassCard(colors), borderColor: colors.border }]}>
          <FeatureIcon name="home-outline" size={22} color={colors.primary} />
          <Text style={[GTYPE.bodyStrong, { color: colors.text, marginTop: SPACING.sm }]}>{t('You’re back home: your usual routine fits again.')}</Text>
          <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 4, lineHeight: 19 }]}>{t('If you changed anything while away, go back to your usual products little by little over a few days.')}</Text>
        </View>
      </Screen>
    )
  }

  const changes = env.changes || []
  return (
    <Screen back title={t('Your environment changed')} subtitle={t('You’re somewhere {what} than home.', { what: (env.labels || []).map(l => t(l)).join(t(' and ')) })}>
      <LabSection style={[styles.section, { color: colors.muted }]}>{t('What this does to your skin')}</LabSection>
      {changes.map(c => WHY[c] ? (
        <View key={c} style={[styles.row, { ...glassCard(colors), borderColor: colors.border }]}>
          <FeatureIcon name={WHY[c].icon} size={18} color={colors.primary} style={{ marginTop: 2 }} />
          <View style={{ flex: 1 }}>
            <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t(WHY[c].title)}</Text>
            <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 3, lineHeight: 19 }]}>{t(WHY[c].text)}</Text>
          </View>
        </View>
      ) : null)}

      {[['Morning', 'sunny-outline', env.morning], ['Evening', 'moon-outline', env.evening]].map(([label, icon, list]) => list?.length ? (
        <View key={label}>
          <LabSection style={[styles.section, { color: colors.muted }]}>{t(label === 'Morning' ? 'Your morning here' : 'Your evening here')}</LabSection>
          <View style={[styles.card, { ...glassCard(colors), borderColor: colors.border, gap: SPACING.sm }]}>
            {list.map(a => (
              <View key={a} style={{ flexDirection: 'row', gap: SPACING.sm }}>
                <FeatureIcon name={icon} size={15} color={colors.primary} style={{ marginTop: 2 }} />
                <Text style={[GTYPE.body, { color: colors.text, flex: 1, lineHeight: 21 }]}>{t(a)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null)}

      <LabSection style={[styles.section, { color: colors.muted }]}>{t('Good to know')}</LabSection>
      <View style={[styles.card, { ...glassCard(colors), borderColor: colors.border, gap: SPACING.sm }]}>
        {ALWAYS.map(a => (
          <Text key={a} style={[GTYPE.caption, { color: colors.textSecondary, lineHeight: 19 }]}>· {t(a)}</Text>
        ))}
      </View>

      <Pressable onPress={() => navigation.navigate('Routines')} style={[styles.link, { borderColor: colors.border }]}>
        <Text style={[GTYPE.bodyStrong, { color: colors.primary, flex: 1 }]}>{t('See my routines')}</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.primary} />
      </Pressable>
    </Screen>
  )
}

const styles = StyleSheet.create({
  section: { marginTop: SPACING.xl, marginBottom: SPACING.sm },
  card: { borderWidth: 1, borderRadius: 20, padding: SPACING.lg, marginTop: SPACING.sm },
  row: { flexDirection: 'row', gap: SPACING.md, borderWidth: 1, borderRadius: 16, padding: SPACING.md, marginBottom: SPACING.sm },
  link: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingVertical: 14, paddingHorizontal: SPACING.lg, marginTop: SPACING.xl },
})
