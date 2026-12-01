import React, { useEffect, useState } from 'react'
import { View, Text, Pressable, Modal, ScrollView, ActivityIndicator, StyleSheet } from 'react-native'
import * as WebBrowser from 'expo-web-browser'
import { KodaFace } from './Koda'
import { glassCard, GTYPE, GFW } from './glossy'
import { useColors } from './ui'
import { useT, useLanguage } from '../utils/LanguageContext'
import { SPACING } from '../utils/theme'
import { kodaFind } from '../utils/koda-ai'
import { jobOf } from '../utils/rekod'
import { getProductsByIds } from '../utils/catalog'

// "Ask Koda to search" (Lita, 2026-12-01): when the catalogue has no product that does
// the same job as hers, Koda searches the web and shows what it found, with where it read
// it. Plainly said: these aren't checked for her skin yet; they join our catalogue after a check.
export default function KodaFindSheet({ visible, product: given, productId, exclude = [], onClose }) {
  const colors = useColors()
  const t = useT()
  const { language } = useLanguage()
  const [state, setState] = useState({ loading: false, products: null, error: null })

  useEffect(() => {
    if (!visible || (!given && !productId)) return undefined
    let live = true
    setState({ loading: true, products: null, error: null })
    ;(async () => {
      const product = given || (await getProductsByIds([productId]).catch(() => []))[0]
      const res = product ? await kodaFind({ product, job: jobOf(product), exclude, language }) : { error: 'no_product' }
      if (live) setState({ loading: false, products: res.products || null, error: res.error || null })
    })()
    return () => { live = false }
  }, [visible, given?.id, productId])

  const error = state.error === 'daily_limit' ? t('You’ve used your Koda questions for today. Come back tomorrow!')
    : state.error === 'consent_required' ? t('Koda needs your OK first: close this screen and open Koda again to accept.')
    : state.error ? t('Koda couldn’t search right now. Check your connection and try again.') : null

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.back, { backgroundColor: 'rgba(30,26,29,0.45)' }]}>
        <View style={[styles.sheet, { ...glassCard(colors), backgroundColor: colors.solid || colors.bg, borderColor: colors.border }]}>
          <ScrollView contentContainerStyle={{ alignItems: 'center' }}>
            <KodaFace mood={state.loading ? 'curious' : 'happy'} size={56} float />
            <Text style={[GTYPE.subheading, { color: colors.text, textAlign: 'center', marginTop: SPACING.md }]}>
              {state.loading ? t('Koda is searching the web…') : t('What Koda found')}
            </Text>
            {state.loading ? (
              <>
                <Text style={[GTYPE.caption, { color: colors.textSecondary, textAlign: 'center', marginTop: SPACING.sm }]}>{t('Products that do the same job as yours, with their full ingredient list.')}</Text>
                <ActivityIndicator color={colors.primary} style={{ marginTop: SPACING.lg }} />
              </>
            ) : error ? (
              <Text style={[GTYPE.caption, { color: colors.textSecondary, textAlign: 'center', marginTop: SPACING.md }]}>{error}</Text>
            ) : !state.products?.length ? (
              <Text style={[GTYPE.caption, { color: colors.textSecondary, textAlign: 'center', marginTop: SPACING.md }]}>{t('Koda didn’t find a product doing exactly the same job with a full ingredient list. Rather nothing than a wrong match.')}</Text>
            ) : (
              <View style={{ alignSelf: 'stretch', gap: SPACING.sm, marginTop: SPACING.lg }}>
                {state.products.map(p => (
                  <View key={`${p.brand}-${p.name}`} style={[styles.item, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{p.brand} {p.name}</Text>
                    {p.why ? <Text style={[GTYPE.caption, { color: colors.textSecondary, lineHeight: 18, marginTop: 2 }]}>{p.why}</Text> : null}
                    {!p.listFound ? <Text style={[GTYPE.caption, { color: colors.warning, marginTop: 4 }]}>{t('Full ingredient list not found online yet.')}</Text> : null}
                    {p.url ? (
                      <Pressable onPress={() => WebBrowser.openBrowserAsync(p.url).catch(() => {})} hitSlop={8} accessibilityRole="link">
                        <Text style={[GTYPE.caption, { color: colors.primary, ...GFW('700'), marginTop: 6 }]}>{t('Where Koda read it')} ›</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))}
                <Text style={[GTYPE.caption, { color: colors.textSecondary, lineHeight: 18, marginTop: SPACING.sm }]}>
                  {t('Found on the web, not checked for your skin yet. We check each one and add it to the catalogue; meanwhile, scan it in the shop before you buy.')}
                </Text>
              </View>
            )}
            <Pressable onPress={onClose} style={[styles.button, { backgroundColor: colors.primary }]} accessibilityRole="button">
              <Text style={[GTYPE.bodyStrong, { color: colors.onPrimary }]}>{t('OK')}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'center', padding: SPACING.xl },
  sheet: { borderRadius: 28, borderWidth: 1, padding: SPACING.xl, maxHeight: '85%' },
  item: { borderRadius: 16, padding: SPACING.md },
  button: { marginTop: SPACING.xl, alignSelf: 'stretch', minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
})
