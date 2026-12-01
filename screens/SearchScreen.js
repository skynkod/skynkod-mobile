import React, { useEffect, useRef, useState } from 'react'
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, Alert } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Screen, Button, EmptyState, useColors } from '../components/ui'
import { usePremium, UnlockButton } from '../components/PremiumLock'
import MatchBadge from '../components/MatchBadge'
import { useAuth } from '../utils/AuthContext'
import { useT } from '../utils/LanguageContext'
import { useSkinProfile } from '../utils/useSkinProfile'
import { searchProducts, linkBarcode } from '../utils/catalog'
import ProductThumb from '../components/ProductThumb'
import { requestProduct } from '../utils/community-data'
import { track } from '../utils/analytics'
import { searchIngredients, ingredientFit, productMatch, badgeText, badgeTone, isUnsuitable } from '../utils/ingredients-guide'
import { logError } from '../utils/errorLogger'
import TrendCard from '../components/TrendCard'
import { findTrend } from '../utils/trends'
import { SPACING, RADIUS } from '../utils/theme'
import { GTYPE, GFW, glassCard, LabSection } from '../components/glossy'
import FeatureIcon from '../components/FeatureIcon'

// What each product is, in plain English, next to names that may be in French.
const CATEGORY_LABEL = { cleanser: 'Cleanser', toner: 'Toner', serum: 'Serum', moisturizer: 'Moisturizer', sunscreen: 'Sunscreen', exfoliant: 'Exfoliant', mask: 'Mask', 'eye care': 'Eye care', 'lip care': 'Lip care' }
const POPULAR = ['Niacinamide', 'Retinol', 'Vitamin C', 'Hyaluronic acid', 'Centella', 'Salicylic acid']

// One search box for products and ingredients; each result shows how well it
// suits the user's skin. Scanning is one tap away.
export default function SearchScreen({ navigation, route }) {
  const colors = useColors()
  const t = useT()
  const { user } = useAuth()
  const profile = useSkinProfile(user?.id)
  const premium = usePremium()
  const [query, setQuery] = useState(route?.params?.query || '')
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(false)
  // Offline is not "no such product": she can try again (bug hunt 2026-12-01).
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const requestId = useRef(0)
  // Coming from an unknown scan: picking a product attaches the barcode to it.
  const pendingBarcode = route?.params?.linkBarcode || null

  // A new search from the scanner replaces what was typed before.
  useEffect(() => {
    if (route?.params?.query !== undefined) setQuery(route.params.query)
  }, [route?.params?.query, route?.params?.linkBarcode])

  const openProduct = (product) => {
    if (!pendingBarcode) return navigation.navigate('Product', { id: product.id })
    Alert.alert(t('Is this your product?'), `${product.brand} · ${product.name}`, [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Yes, link it'),
        onPress: async () => {
          const result = await linkBarcode(pendingBarcode, product.id)
          navigation.setParams({ linkBarcode: undefined })
          if (result.error && result.error !== 'barcode_taken') {
            Alert.alert(t('Error'), t("Couldn't save this barcode. Try again."))
            return
          }
          // Checked by the team before it reaches everyone's scanner.
          if (result.pending) Alert.alert(t('Thank you! 🌿'), t('We’ll check this barcode and add it for everyone. You’ll earn points towards the Official Contributor badge.'))
          navigation.navigate('Product', { id: product.id })
        },
      },
    ])
  }

  // Searching products and ingredients is Premium; checking a trend is free for everyone (Lita, 2026-10-25).
  const locked = premium === false && !pendingBarcode
  const trend = findTrend(query)
  const ingredients = locked ? [] : searchIngredients(query).slice(0, 3)

  // Searches 300 ms after the user stops typing; ignores stale answers.
  useEffect(() => {
    const q = query.trim()
    setFailed(false)
    if (q.length < 2 || locked) {
      setProducts([])
      return
    }
    const id = ++requestId.current
    setLoading(true)
    let wanted
    const timer = setTimeout(async () => {
      try {
        const rows = await searchProducts(q)
        if (id === requestId.current) setProducts(rows)
        // Nothing found for a real-looking name: noted as a wanted product only
        // once she has stopped typing for a moment, never for half a word.
        if (id === requestId.current && !rows.length && q.length >= 4 && !searchIngredients(q).length) {
          wanted = setTimeout(() => {
            requestProduct('name', q).catch(() => {})
            track('search_no_result', { q: q.slice(0, 60) })
          }, 3000)
        }
      } catch (error) {
        if (id === requestId.current) setFailed(true)
        await logError('SearchScreen_search', error, { q }, 'warn')
      } finally {
        if (id === requestId.current) setLoading(false)
      }
    }, 300)
    return () => { clearTimeout(timer); clearTimeout(wanted) }
  }, [query, locked, retry])

  const hasQuery = query.trim().length >= 2

  // Searching without the product in hand is Premium, like Yuka; scanning stays
  // free, and so does finding a product to teach the scanner an unknown barcode.
  const pitch = (
    <View style={[styles.pitch, { ...glassCard(colors), borderColor: colors.border }]}>
      <Text style={[GTYPE.overline, { color: colors.primary }]}>{t('PREMIUM')}</Text>
      <Text style={[GTYPE.bodyStrong, { color: colors.text, marginTop: SPACING.xs }]}>{t('Search any product or ingredient')}</Text>
      <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: SPACING.xs, lineHeight: 18 }]}>
        {t('Check a product before you buy it, or learn what an ingredient does, without needing the bottle in your hands.')}
      </Text>
      <UnlockButton style={{ marginTop: SPACING.md, alignSelf: 'stretch' }} />
      <Button title={t('Scan a product, it’s free')} icon="scan-outline" variant="secondary" onPress={() => navigation.navigate('Scanner')} style={{ marginTop: SPACING.sm, alignSelf: 'stretch' }} />
    </View>
  )

  return (
    <Screen back keyboard>
      <View style={[styles.searchBar, { ...glassCard(colors), borderColor: colors.border }]}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={locked ? t('Check a tip seen online') : t('Search a product, ingredient or tip')}
          placeholderTextColor={colors.muted}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.input, { color: colors.text }]}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel={t('Clear')}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => navigation.navigate('Scanner')} hitSlop={10} accessibilityLabel={t('Scan a product')}>
          <FeatureIcon glossy name="scan-outline" size={22} color={colors.primary} />
        </Pressable>
      </View>

      {pendingBarcode ? (
        <View style={[styles.linkBanner, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="barcode-outline" size={18} color={colors.primary} />
          <Text style={[GTYPE.caption, { color: colors.text, flex: 1 }]}>{t('Tap your product to teach the scanner its barcode.')}</Text>
        </View>
      ) : null}

      {/* The trend she typed, checked (free) */}
      {hasQuery && trend ? <TrendCard trend={trend} profile={profile} style={{ marginTop: SPACING.lg }} /> : null}

      {!hasQuery ? (
        <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: SPACING.md, lineHeight: 18 }]}>
          {t('Seen a skincare tip on TikTok? Type it to check it, like “toothpaste on a pimple”. Free.')}
        </Text>
      ) : null}

      {locked ? (hasQuery && trend ? null : pitch) : null}

      {!hasQuery && !locked ? (
        <>
          <LabSection style={[styles.section, { color: colors.muted }]}>{t('POPULAR INGREDIENTS')}</LabSection>
          <View style={styles.chips}>
            {POPULAR.map(p => (
              <Pressable key={p} onPress={() => setQuery(p)} style={[styles.chip, { ...glassCard(colors), borderColor: colors.border }]}>
                <Text style={[GTYPE.caption, { color: colors.text, ...GFW('600') }]}>{t(p)}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => navigation.navigate('Scanner')} style={[styles.scanCard, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="barcode-outline" size={28} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t('Scan a product')}</Text>
              <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 2 }]}>{t('Point your camera at the barcode')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.primary} />
          </Pressable>
        </>
      ) : null}

      {hasQuery && ingredients.length ? (
        <>
          <LabSection style={[styles.section, { color: colors.muted }]}>{t('INGREDIENTS')}</LabSection>
          {ingredients.map(entry => {
            const fit = ingredientFit(entry, profile)
            return (
              <Pressable
                key={entry.id}
                onPress={() => navigation.navigate('Ingredient', { id: entry.id })}
                style={[styles.row, { ...glassCard(colors), borderColor: colors.border }]}
              >
                <View style={[styles.thumb, { backgroundColor: colors.primarySoft }]}>
                  <FeatureIcon name="flask-outline" size={20} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t(entry.name)}</Text>
                  <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>{t(entry.what)}</Text>
                </View>
                <MatchBadge tone={fit.tone} label={t(fit.label)} />
              </Pressable>
            )
          })}
        </>
      ) : null}

      {hasQuery && !locked ? (
        <>
          <LabSection style={[styles.section, { color: colors.muted }]}>{t('PRODUCTS')}</LabSection>
          {loading && !products.length ? <ActivityIndicator color={colors.primary} style={{ marginTop: SPACING.lg }} /> : null}
          {!loading && !products.length && failed ? (
            <EmptyState icon="cloud-offline-outline" title={t('Check your connection and try again.')} action={t('Try again')} onAction={() => setRetry(n => n + 1)} />
          ) : null}
          {!loading && !products.length && !failed ? (
            <View style={[styles.empty, { borderColor: colors.border }]}>
              <Text style={[GTYPE.body, { color: colors.textSecondary, textAlign: 'center' }]}>
                {t("We couldn't find this product yet. Try scanning its barcode.")}
              </Text>
            </View>
          ) : null}
          {products
            .map(product => ({ product, match: productMatch(product, profile) }))
            .sort((a, b) => Number(isUnsuitable(a.match)) - Number(isUnsuitable(b.match)))
            .map(({ product, match }) => {
            return (
              <Pressable
                key={product.id}
                onPress={() => openProduct(product)}
                style={[styles.row, { ...glassCard(colors), borderColor: colors.border }]}
              >
                <ProductThumb product={product} style={styles.photo} />
                <View style={{ flex: 1 }}>
                  <Text style={[GTYPE.caption, { color: colors.textSecondary }]} numberOfLines={1}>{product.brand}{product.category ? ` · ${t(CATEGORY_LABEL[product.category] || product.category)}` : ''}</Text>
                  <Text style={[GTYPE.bodyStrong, { color: colors.text }]} numberOfLines={2}>{product.name}</Text>
                </View>
                <MatchBadge tone={badgeTone(match)} label={t(badgeText(match))} />
              </Pressable>
            )
          })}
        </>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  pitch: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACING.lg, marginTop: SPACING.xl },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, height: 50, borderRadius: 999, borderWidth: 1, paddingHorizontal: SPACING.lg },
  input: { flex: 1, fontSize: 16, height: '100%' },
  section: { fontSize: 12, ...GFW('700'), letterSpacing: 0.8, marginTop: SPACING.xl, marginBottom: SPACING.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  scanCard: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, borderRadius: RADIUS.lg, padding: SPACING.lg, marginTop: SPACING.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, borderRadius: RADIUS.md, borderWidth: StyleSheet.hairlineWidth, padding: SPACING.md, marginBottom: SPACING.sm },
  thumb: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 44, height: 44, borderRadius: 8, backgroundColor: '#FFFFFF' },
  linkBanner: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, borderRadius: RADIUS.md, padding: SPACING.md, marginTop: SPACING.md },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: RADIUS.md, padding: SPACING.xl },
})
