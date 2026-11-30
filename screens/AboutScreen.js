import React from 'react'
import { View, Text, StyleSheet, Linking, Image } from 'react-native'
import { logError } from '../utils/errorLogger'
import { APP_INFO } from '../utils/constants'
import { Screen, Card, SectionHeader, ListRow, useColors } from '../components/ui'
import { SPACING } from '../utils/theme'
import { GTYPE } from '../components/glossy'
import { useT } from '../utils/LanguageContext'

const LOGO = require('../assets/images/skynkod-logo.png')
const LOGO_RATIO = 1306 / 333

const FEATURES = [
  'Daily skin tracking and journaling',
  'Personal advice from Koda, our AI',
  'Progress photo management',
  'Routine building and tracking',
  'Product tracking and analytics',
  'Budget management for skincare products',
]

export default function AboutScreen() {
  const colors = useColors()
  const t = useT()

  const open = async (url) => {
    try {
      if (await Linking.canOpenURL(url)) await Linking.openURL(url)
    } catch (error) {
      await logError('AboutScreen_openLink', error, { url })
    }
  }

  return (
    <Screen back>
      <View style={styles.hero}>
        <Image source={LOGO} style={styles.logo} resizeMode="contain" accessibilityLabel="Skynkod" />
        <Text style={[GTYPE.body, { color: colors.muted }]}>{t('Your skin. Your code. Decoded daily.')} · v{APP_INFO.version}</Text>
      </View>

      <Card>
        <Text style={[GTYPE.body, { color: colors.textSecondary }]}>
          {t('Skynkod reads your products, follows your skin day after day and teaches you how to care for it, based on your skin type and concerns. For personal questions, Koda, our AI, is here to help.')}
        </Text>
      </Card>

      <SectionHeader title={t('What you can do')} style={{ marginTop: SPACING.xl }} />
      <Card>
        {FEATURES.map((f, idx) => (
          <View key={f} style={[styles.feature, idx === FEATURES.length - 1 && { marginBottom: 0 }]}>
            <View style={[styles.bullet, { backgroundColor: colors.primary }]} />
            <Text style={[GTYPE.body, { color: colors.text, flex: 1 }]}>{t(f)}</Text>
          </View>
        ))}
      </Card>

      <SectionHeader title={t('Support & legal')} style={{ marginTop: SPACING.xl }} />
      <Card padded={false} style={{ paddingHorizontal: SPACING.lg }}>
        <ListRow icon="mail-outline" title={t('Contact support')} subtitle="support@skynkod.com" onPress={() => open('mailto:support@skynkod.com')} />
        <ListRow icon="globe-outline" title={t('Website')} subtitle="skynkod.com" onPress={() => open('https://skynkod.com')} />
        <ListRow icon="shield-outline" title={t('Privacy policy')} onPress={() => open('https://skynkod.com/privacy')} />
        <ListRow icon="document-text-outline" title={t('Terms of service')} onPress={() => open('https://skynkod.com/terms')} />
        <ListRow icon="server-outline" title={t('Product data: Open Beauty Facts')} subtitle={t('Open Database License (ODbL)')} onPress={() => open('https://world.openbeautyfacts.org')} last />
      </Card>

      <Text style={[GTYPE.caption, { color: colors.muted, textAlign: 'center', marginTop: SPACING.xxl }]}>{t('Made with care for your skin 💜')}</Text>
    </Screen>
  )
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginBottom: SPACING.xxl },
  logo: { width: 200, height: 200 / LOGO_RATIO, marginTop: SPACING.lg, marginBottom: SPACING.md },
  feature: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginBottom: SPACING.md },
  bullet: { width: 6, height: 6, borderRadius: 3 },
})
