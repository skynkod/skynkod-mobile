import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useFocusEffect } from '@react-navigation/native'
import { trackProductPage, trackBuyCheck } from '../utils/journey'
import { View, Text, Pressable, StyleSheet, Alert } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Screen, LoadingView, EmptyState, useColors } from '../components/ui'
import { usePremium, PremiumBlur } from '../components/PremiumLock'
import { useAuth } from '../utils/AuthContext'
import { useT } from '../utils/LanguageContext'
import { useSkinProfile } from '../utils/useSkinProfile'
import StopAdvice, { useStopAdvice } from '../components/StopAdvice'
import PurgeCard from '../components/PurgeCard'
import { PatchTestOffer } from '../components/PatchTest'
import { purgeOfferFor, purgeCheckOf } from '../utils/purge-check'
import BuyAdvice from '../components/BuyAdvice'
import AskKodaLink from '../components/AskKodaLink'
import { buyVerdict, concernToSuggest } from '../utils/buy-advice'
import { getProduct, addToMyProducts, myProductStatus, getMyProducts } from '../utils/catalog'
import ProductThumb from '../components/ProductThumb'
import { CONCERN_CONDITIONS } from '../utils/encyclopedia/conditions'
import { retailersFor, openRetailer, SHOP_LINKS_ENABLED } from '../utils/shop'
import { getPriceStats } from '../utils/community-data'
import { formatMAD } from '../utils/skynbudget'
import { productMatch, getIngredient } from '../utils/ingredients-guide'
import { logError } from '../utils/errorLogger'
import { safeAlternativeFor, concernAlternativeFor } from '../utils/rekod'
import KodaFindSheet from '../components/KodaFindSheet'
import { SPACING, RADIUS } from '../utils/theme'
import { GTYPE, GFW, glassCard, LabSection } from '../components/glossy'
import FeatureIcon from '../components/FeatureIcon'
import { useKodaSay } from '../components/Koda'

// A product: its match with the user's skin first, the why underneath, then
// key ingredients. The full INCI list stays folded away.
export default function ProductScreen({ navigation, route }) {
  const colors = useColors()
  const t = useT()
  const { user } = useAuth()
  const profile = useSkinProfile(user?.id)
  const stopAdvice = useStopAdvice(user?.id, profile)
  // Free: the verdict and every safety warning. Premium: what each ingredient
  // does, and the better alternatives.
  const premium = usePremium()
  const lockedDetail = premium === false
  const [product, setProduct] = useState(route?.params?.product || null)
  const [loading, setLoading] = useState(!product)
  const [showAll, setShowAll] = useState(false)
  const [adding, setAdding] = useState(false)
  const [status, setStatus] = useState(null) // null | 'owned' | 'to_buy'
  // "New product" mode: the patch test line shows right after "I have it" (Lita, 2026-10-25).
  const [justOwned, setJustOwned] = useState(false)
  // What she owns, for "Should I buy this?"
  const [owned, setOwned] = useState(null)
  const [prices, setPrices] = useState(null)
  const [findOpen, setFindOpen] = useState(false)
  const [alt, setAlt] = useState(null) // { safe, alternative } for her skin
  const [forConcern, setForConcern] = useState(null) // { alternative, concern } after a "Probably not"
  // A new scan of the same product clears the page below: everything reloads with it (bug hunt 2026-12-01).
  const scanKey = route?.params?.fromScan
  // Product details studied count once for My Skin Journey.
  useEffect(() => { if (user?.id && product?.id) trackProductPage(user.id, product.id) }, [user?.id, product?.id])
  // Smart Shopper: "Should I buy this?" seen on a product she doesn't own.
  useEffect(() => { if (user?.id && product?.id && owned && !owned.some(p => p.id === product.id)) trackBuyCheck(user.id, String(product.id)) }, [user?.id, product?.id, owned])
  useEffect(() => {
    if (!user?.id || !product?.id) return
    setAlt(null)
    safeAlternativeFor(user.id, product).then(setAlt).catch(() => setAlt(null))
  }, [user?.id, product?.id, scanKey])
  // "Probably not": a product for her main concern, or nothing if she already has what she needs.
  const concern = owned && product && status !== 'owned' ? concernToSuggest({ product, profile, owned }) : null
  useEffect(() => {
    setForConcern(null)
    if (!user?.id || !product?.id || !concern) return
    concernAlternativeFor(user.id, product, concern, owned)
      .then(alternative => setForConcern(alternative ? { alternative, concern } : null))
      .catch(() => setForConcern(null))
  }, [user?.id, product?.id, concern, owned])
  useEffect(() => {
    if (!product?.id) return
    getPriceStats(product.id).then(setPrices).catch(() => setPrices(null))
  }, [product?.id, scanKey])

  // "Spots since you started it?": only for a product started in the last 8 weeks (Lita, 2026-10-25).
  const [purgeOffer, setPurgeOffer] = useState(null)
  const [purgeOpen, setPurgeOpen] = useState(null)
  useEffect(() => {
    if (!user?.id || !product?.id) return
    purgeOfferFor(user.id, product).then(setPurgeOffer).catch(() => setPurgeOffer(null))
  }, [user?.id, product?.id, scanKey])
  // After her answers, the card shows its answer; once read, it's gone.
  const onPurgeChange = async () => {
    const check = await purgeCheckOf(user.id, product.id)
    setPurgeOffer(null)
    setPurgeOpen(check && !check.seen ? { kind: 'result', check } : null)
  }

  // Is it already on the user's shelf or wishlist?
  // Read again each time the page comes back, as she may have changed it elsewhere (bug hunt 2026-12-01).
  useFocusEffect(useCallback(() => {
    if (!user?.id || !product?.id) return
    myProductStatus(user.id, product.id).then(setStatus).catch(() => {})
    getMyProducts(user.id).then(rows => setOwned(rows.filter(r => r.status === 'owned' && r.product).map(r => r.product))).catch(() => setOwned([]))
  }, [user?.id, product?.id, scanKey]))

  // The page stays mounted between visits (tabs): every new product it is opened
  // with replaces the last one, and nothing of the previous product stays on
  // screen (audit 2026-11-30: the second scan showed the first product).
  const paramId = route?.params?.id
  const paramProduct = route?.params?.product
  // Offline is not "not found": the page offers to try again (bug hunt 2026-12-01).
  const [loadFailed, setLoadFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    setLoadFailed(false)
    setShowAll(false)
    setStatus(null)
    setJustOwned(false)
    setAlt(null)
    setPrices(null)
    setPurgeOffer(null)
    setPurgeOpen(null)
    if (paramProduct) {
      setProduct(paramProduct)
      setLoading(false)
      return
    }
    setProduct(null)
    if (!paramId) { setLoading(false); return }
    let live = true
    setLoading(true)
    getProduct(paramId)
      .then(p => { if (live) setProduct(p) })
      .catch(error => {
        if (live && error?.code !== 'PGRST116') setLoadFailed(true) // PGRST116: no such product (bug hunt 2026-12-01)
        logError('ProductScreen_load', error, { id: paramId }, 'warn')
      })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [paramId, paramProduct, route?.params?.fromScan, retry])

  // Right after a scan, Koda gives his word on it (Lita, 2026-11-09): once per scan.
  const kodaSay = useKodaSay()
  const saidFor = useRef(null)
  useEffect(() => {
    const scan = route?.params?.fromScan
    if (!scan || !product || !profile || saidFor.current === scan) return
    saidFor.current = scan
    const said = productMatch(product, profile)
    if (said.tone === 'danger' || said.tone === 'warning') kodaSay(t('Not for your skin. Let’s find better.'), 'calm')
    // Not a word of praise for a product whose ingredients we couldn't check (safety tests, 2026-11-30).
    else if (said.tone === 'success' && !said.partial) kodaSay(t('A good match for your skin.'), 'joy')
  }, [route?.params?.fromScan, product, profile])

  if (loading) return <LoadingView />
  if (!product && loadFailed) return <Screen back><EmptyState icon="cloud-offline-outline" title={t('Couldn’t load this product')} description={t('Check your connection and try again.')} action={t('Try again')} onAction={() => setRetry(n => n + 1)} actionVariant="primary" /></Screen>
  if (!product) return <Screen back><EmptyState icon="alert-circle-outline" title={t('Product not found')} /></Screen>

  const match = productMatch(product, profile)
  // After a "Probably not", only the product for her main concern; otherwise the closest safe one.
  const probablyNot = owned && status !== 'owned' && buyVerdict({ product, profile, owned })?.answer === 'probablyNot'
  const altShown = probablyNot ? forConcern : owned && alt && !alt.safe ? alt : null

  // Adding a product the user should avoid needs a clear, explained warning.
  const confirmAdd = (nextStatus) => {
    if (!match.avoid.length && !match.triggered.length) return add(nextStatus)
    const first = match.avoid[0] || match.triggered[0]
    Alert.alert(match.avoid.length ? t('Not recommended for you') : t('Not for your skin'), `${t(first.text)}.${first.detail ? `\n\n${t(first.detail)}` : ''}`, [
      { text: t('Add anyway'), style: 'destructive', onPress: () => add(nextStatus) },
      { text: t("Don't add"), style: 'cancel' },
    ])
  }

  const add = async (nextStatus) => {
    setAdding(true)
    try {
      await addToMyProducts(user.id, product, nextStatus)
      setStatus(nextStatus)
      if (nextStatus === 'owned') setJustOwned(true)
    } catch (error) {
      await logError('ProductScreen_add', error, { id: product.id }, 'warn')
      Alert.alert(t('Error'), t("Couldn't add this product. Try again."))
    } finally {
      setAdding(false)
    }
  }

  return (
    <Screen back>
      <View style={styles.hero}>
        <ProductThumb product={product} style={styles.image} />
        <View style={{ flex: 1 }}>
          {product.brand ? <Text style={[GTYPE.caption, { color: colors.textSecondary }]}>{product.brand}</Text> : null}
          <Text style={[styles.name, { color: colors.text }]}>{product.name || t('Product from your photo')}</Text>
          <Text style={[GTYPE.caption, { color: colors.muted, marginTop: 4, textTransform: 'capitalize' }]}>{t(product.category)}</Text>
          {prices ? (
            <Text style={[GTYPE.caption, { color: colors.text, marginTop: 6 }]}>
              <Text style={{ ...GFW('700') }}>~{formatMAD(prices.typical)}</Text>
              <Text style={{ color: colors.textSecondary }}> {t('usual price')} · {t('{n} purchases', { n: prices.purchases })}{prices.top_store ? ` · ${t('often at {store}', { store: t(prices.top_store) })}` : ''}</Text>
            </Text>
          ) : null}
        </View>
      </View>

      {/* Read from a photo of its ingredient list (Lita, 30 Nov 2026): say so, and thank the person. */}
      {product.fromPhoto ? (
        <View style={[styles.decision, { borderColor: colors.border, ...glassCard(colors) }]}>
          <View style={styles.decisionRow}>
            <Ionicons name="camera-outline" size={20} color={colors.primary} style={{ marginTop: 1 }} />
            <View style={{ flex: 1 }}>
              <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t('Read from your photo')}</Text>
              <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 2, lineHeight: 18 }]}>
                {route?.params?.photo?.published
                  ? t('Thanks to you, this product is now in Skynkod for everyone.')
                  : route?.params?.photo?.saved
                  ? t('Thank you! We’ll check this list, then add the product for everyone. Every product accepted counts towards your Official Contributor badge, and every 25 give you a month of Premium.')
                  : t('Check the list on the pack if something looks different.')}
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      {/* One decision card (Lita's audit, 2026-10-24): her skin today, whether to
          buy it or stop it, and Koda; the full verdict and ingredients follow. */}
      {product ? (
        <View style={[styles.decision, { borderColor: colors.border, ...glassCard(colors) }]}>
          {match.notNow && match.tone !== 'danger' ? (
            <View style={styles.decisionRow}>
              <Ionicons name="time-outline" size={20} color={colors.warning} style={{ marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t(match.notNow.title)}</Text>
                <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 2, lineHeight: 18 }]}>{t(match.notNow.text)}. {t(match.notNow.detail)}</Text>
              </View>
            </View>
          ) : null}
          {owned && status !== 'owned' ? (
            <BuyAdvice verdict={buyVerdict({ product, profile, owned })} premium={stopAdvice.premium} style={{ marginBottom: 0, marginTop: match.notNow ? SPACING.md : 0 }} />
          ) : null}
          {(product.id && stopAdvice.inRoutine(product.id)) ? (
            <StopAdvice advice={stopAdvice.adviceFor(product)} product={product} inRoutine premium={stopAdvice.premium}
              onStop={() => stopAdvice.stop(product)} onKeep={() => stopAdvice.keep(product, stopAdvice.adviceFor(product)?.kind)} />
          ) : null}
          <View style={[styles.decisionFoot, { borderTopColor: colors.border }, !((match.notNow && match.tone !== 'danger') || (owned && status !== 'owned') || ((product.id && stopAdvice.inRoutine(product.id)) && stopAdvice.adviceFor(product))) && styles.decisionFootAlone]}>
            <AskKodaLink label="Ask Koda about this product" returnTo="Product"
              prefill={t('Should I use {product} with my routine? How and when?', { product: product.name || t('this product') })} />
            {purgeOffer && !purgeOpen ? (
              <Pressable onPress={() => setPurgeOpen(purgeOffer)} hitSlop={4} style={{ marginTop: SPACING.sm }}>
                <Text style={[GTYPE.caption, { color: colors.primary, ...GFW('700') }]}>{t('Spots since you started it? Purging or a reaction')} ›</Text>
              </Pressable>
            ) : null}
            {purgeOpen ? <PurgeCard userId={user.id} state={purgeOpen} onChange={onPurgeChange} style={{ marginTop: SPACING.md }} /> : null}
            {profile?.priority && CONCERN_CONDITIONS[profile.priority] ? (
              <Pressable onPress={() => navigation.navigate('Condition', { id: CONCERN_CONDITIONS[profile.priority][0] })} hitSlop={4} style={{ marginTop: SPACING.sm }}>
                <Text style={[GTYPE.caption, { color: colors.primary, ...GFW('700') }]}>{t('What skincare can and can’t do for your {concern}', { concern: t(profile.priority).toLowerCase() })} ›</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* No full ingredient list: say it plainly instead of a score we can't stand behind */}
      {match.partial && !['danger', 'warning'].includes(match.tone) ? (
        <View style={[styles.matchCard, { backgroundColor: colors.surface }]}>
          <View style={styles.matchHead}>
            <Ionicons name="help-circle" size={40} color={colors.muted} />
            <View style={{ flex: 1 }}>
              <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t('Not checked yet')}</Text>
              <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 2, lineHeight: 18 }]}>
                {t('We don’t have this product’s full ingredient list yet, so we can’t check it against your skin.')}
              </Text>
            </View>
          </View>
        </View>
      ) : (
      <View style={[styles.matchCard, { backgroundColor: { danger: colors.dangerSoft, warning: colors.warningSoft, watch: colors.cautionSoft, neutral: colors.surface }[match.tone] || colors.successSoft }]}>
        <View style={styles.matchHead}>
          {match.tone === 'success' ? (
            <Text style={[styles.matchScore, { color: colors.success }]}>{match.score}%</Text>
          ) : (
            <Ionicons
              name={{ danger: 'close-circle', warning: 'flask', watch: 'eye' }[match.tone] || 'help-circle'}
              size={40}
              color={{ danger: colors.danger, warning: colors.warning, watch: colors.caution }[match.tone] || colors.muted}
            />
          )}
          <View style={{ flex: 1 }}>
            <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t(match.label)}</Text>
            <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              {profile?.skin_type ? t('Compared with your Skyn Profile') : t('Add your skin type for a personal match')}
            </Text>
          </View>
        </View>
        {match.good.map((r, idx) => (
          <View key={`g${idx}`} style={styles.reason}>
            <Ionicons name="checkmark-circle" size={16} color={colors.success} />
            <Text style={[GTYPE.caption, { color: colors.text, flex: 1 }]}>{t(r.text)}</Text>
          </View>
        ))}
        {(match.notes || []).map((r, idx) => (
          <View key={`n${idx}`} style={styles.reason}>
            <Ionicons name="information-circle" size={16} color={colors.muted} />
            <Text style={[GTYPE.caption, { color: colors.text, flex: 1 }]}>{t(r.text)}</Text>
          </View>
        ))}
        {match.unverified.map((r, idx) => (
          <View key={`u${idx}`} style={styles.reason}>
            <Ionicons name="help-circle" size={16} color={colors.muted} />
            <Text style={[GTYPE.caption, { color: colors.text, flex: 1 }]}>{t(r.text)}</Text>
          </View>
        ))}
        {match.partial ? (
          <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: SPACING.sm }]}>
            {t('Based on its key ingredients only: we don’t have the full list yet.')}
          </Text>
        ) : null}
      </View>
      )}

      {/* Not 100% safe for her: the closest product that is */}
      {altShown?.alternative && lockedDetail ? (
        <PremiumBlur locked title="A better product for your skin" text="Premium shows the closest product that is 100% safe for you." style={{ marginTop: SPACING.lg, minHeight: 150 }}>
          <View style={[styles.altCard, { backgroundColor: '#5E3F56', marginTop: 0 }]}>
            <FeatureIcon name="shield-checkmark-outline" size={22} color="#A8E2BC" />
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#C5A8BB', fontSize: 10, ...GFW('700'), letterSpacing: 1.2 }}>{t('100% SAFE FOR YOUR SKIN')}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 15, ...GFW('600'), marginTop: 2 }}>{altShown.alternative.brand} {altShown.alternative.name}</Text>
            </View>
          </View>
        </PremiumBlur>
      ) : altShown ? (
        altShown.alternative ? (
          <Pressable onPress={() => navigation.navigate('Product', { id: altShown.alternative.id, product: undefined })} style={[styles.altCard, { backgroundColor: '#5E3F56' }]}>
            <FeatureIcon name="shield-checkmark-outline" size={22} color="#A8E2BC" />
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#C5A8BB', fontSize: 10, ...GFW('700'), letterSpacing: 1.2 }}>{t('100% SAFE FOR YOUR SKIN')}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 15, ...GFW('600'), marginTop: 2 }}>{altShown.alternative.brand} {altShown.alternative.name}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12, marginTop: 2 }}>{altShown.concern ? t('Targets {concern}, your main concern, and suits your skin.', { concern: t(altShown.concern).toLowerCase() }) : altShown.close ? (altShown.kind === 'sunscreen' ? t('Same protection or more, with other filters: the texture and finish may feel different.') : t('Also contains {active}, with other actives: less concentrated than this one.', { active: t(altShown.active) })) : altShown.kind === 'sunscreen' ? t('Same protection, same kind of filters, without the ingredients that bother your skin.') : altShown.active ? t('Same active at a similar dose ({active}), without the ingredients that bother your skin.', { active: t(altShown.active) }) : t('A similar product without the ingredients that bother your skin.')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#C5A8BB" />
          </Pressable>
        ) : (
          <View style={[styles.altCard, { backgroundColor: colors.surface }]}>
            <FeatureIcon name="search-outline" size={20} color={colors.muted} />
            <View style={{ flex: 1 }}>
              <Text style={[GTYPE.caption, { color: colors.textSecondary }]}>{altShown.active ? t("We couldn't find another product with {active} that is 100% safe for your skin yet.", { active: altShown.active.toLowerCase() }) : t("We couldn't find a similar product that is 100% safe for your skin in our catalogue yet.")}</Text>
              {/* Koda searches the web for one (Lita, 2026-12-01) */}
              <Text onPress={() => setFindOpen(true)} style={[GTYPE.caption, { color: colors.primary, ...GFW('700'), marginTop: 4 }]}>{t('Ask Koda to search the web')} ›</Text>
              <KodaFindSheet visible={findOpen} product={product} onClose={() => setFindOpen(false)} />
            </View>
          </View>
        )
      ) : null}

      {match.avoid.length ? (
        <View style={[styles.avoidCard, { backgroundColor: colors.dangerSoft }]}>
          <View style={styles.avoidHead}>
            <Ionicons name="close-circle" size={20} color={colors.danger} />
            <Text style={[GTYPE.bodyStrong, { color: colors.danger }]}>{t('Why we say avoid')}</Text>
          </View>
          {match.avoid.map((a, idx) => (
            <View key={idx} style={{ marginTop: SPACING.sm }}>
              <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t(a.text)}</Text>
              {a.detail ? <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 4, lineHeight: 18 }]}>{t(a.detail)}</Text> : null}
              {a.alternatives.length && lockedDetail ? (
                <Text style={[GTYPE.caption, { color: colors.text, ...GFW('700'), marginTop: SPACING.md }]} onPress={() => navigation.navigate('Premium')}>
                  {t('Safer alternatives')} · <Text style={{ color: '#5E3F56' }}>{t('with Premium')} ◆</Text>
                </Text>
              ) : a.alternatives.length ? (
                <>
                  <Text style={[GTYPE.caption, { color: colors.text, ...GFW('700'), marginTop: SPACING.md }]}>{t('Safer alternatives')}</Text>
                  <View style={styles.altRow}>
                    {a.alternatives.map(id => (
                      <Pressable
                        key={id}
                        onPress={() => navigation.navigate('Ingredient', { id })}
                        style={[styles.altChip, { ...glassCard(colors), borderColor: colors.border }]}
                      >
                        <Text style={[GTYPE.caption, { color: colors.primary, ...GFW('700') }]}>{t(getIngredient(id)?.name || id)}</Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {match.triggers.length ? (
        <>
          <LabSection style={[styles.section, { color: colors.muted }]}>{t('INGREDIENTS TO KNOW')}</LabSection>
          {match.triggers.map((tr, idx) => {
            const lv = {
              avoid: { label: 'Avoid', bg: colors.dangerSoft, fg: colors.danger, icon: 'close-circle' },
              patch: { label: 'Patch test first', bg: colors.warningSoft, fg: colors.warning, icon: 'flask' },
              watch: { label: 'Keep an eye', bg: colors.cautionSoft, fg: colors.caution, icon: 'eye' },
            }[tr.level]
            return (
              <View key={idx} style={[styles.triggerCard, { borderColor: colors.border, ...glassCard(colors) }]}>
                <View style={[styles.levelChip, { backgroundColor: lv.bg }]}>
                  <FeatureIcon name={lv.icon} size={13} color={lv.fg} />
                  <Text style={[styles.levelText, { color: lv.fg }]}>{t(lv.label)}</Text>
                </View>
                <Text style={[GTYPE.bodyStrong, { color: colors.text, marginTop: SPACING.sm }]}>{t(tr.text)}</Text>
                <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 4, lineHeight: 18 }]}>{t(tr.detail)}</Text>
                {tr.about ? (
                  <Text style={[GTYPE.caption, { color: colors.muted, marginTop: 6, lineHeight: 17 }]}>{t('What it is:')} {t(tr.about)}</Text>
                ) : null}
              </View>
            )
          })}
        </>
      ) : null}

      {match.found.length && lockedDetail ? (
        <>
          <LabSection style={[styles.section, { color: colors.muted }]}>{t('KEY INGREDIENTS')}</LabSection>
          <PremiumBlur locked title="Every ingredient explained" text="What each ingredient of this product does for your skin.">
            {match.found.slice(0, 3).map(entry => (
              <View key={entry.id} style={[styles.ingredient, { borderBottomColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t(entry.name)}</Text>
                  <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={2}>{t(entry.what)}</Text>
                </View>
              </View>
            ))}
          </PremiumBlur>
        </>
      ) : match.found.length ? (
        <>
          <LabSection style={[styles.section, { color: colors.muted }]}>{t('KEY INGREDIENTS')}</LabSection>
          {match.found.map(entry => (
            <Pressable
              key={entry.id}
              onPress={() => navigation.navigate('Ingredient', { id: entry.id })}
              style={[styles.ingredient, { borderBottomColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t(entry.name)}</Text>
                <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={2}>{t(entry.what)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          ))}
        </>
      ) : null}

      {product.ingredients_text ? (
        <Pressable onPress={() => setShowAll(!showAll)} style={{ marginTop: SPACING.lg }}>
          <Text style={[GTYPE.caption, { color: colors.primary, ...GFW('700') }]}>
            {showAll ? t('Hide full ingredient list') : t('See full ingredient list')}
          </Text>
          {showAll ? <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: SPACING.sm, lineHeight: 18 }]}>{product.ingredients_text}</Text> : null}
        </Pressable>
      ) : null}

      {status === 'owned' ? (
        <Pressable onPress={() => navigation.navigate('Products')} style={[styles.statusBar, { backgroundColor: colors.successSoft }]}>
          <Ionicons name="checkmark-circle" size={20} color={colors.success} />
          <Text style={[GTYPE.bodyStrong, { color: colors.success, flex: 1 }]}>{t('In my products')}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.success} />
        </Pressable>
      ) : null}
      {status === 'owned' && justOwned ? <PatchTestOffer userId={user?.id} product={product} profile={profile} /> : null}
      {/* A list read from a photo has no catalogue product yet: nothing to add to a shelf. */}
      {status === 'owned' || !product.id ? null : (
        <>
          {status === 'to_buy' ? (
            <View style={[styles.statusBar, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="bag-handle" size={18} color={colors.primary} />
              <Text style={[GTYPE.bodyStrong, { color: colors.primary, flex: 1 }]}>{t('In your To buy list')}</Text>
            </View>
          ) : null}
          <Pressable
            onPress={() => confirmAdd('owned')}
            disabled={adding}
            style={({ pressed }) => [styles.addButton, { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 }]}
          >
            <Ionicons name="checkmark" size={20} color="#FFFFFF" />
            <Text style={styles.addText}>{adding ? t('Adding…') : status === 'to_buy' ? t('I bought it') : t('I have it')}</Text>
          </Pressable>
          {status !== 'to_buy' ? (
            <Pressable
              onPress={() => confirmAdd('to_buy')}
              disabled={adding}
              style={({ pressed }) => [styles.secondaryButton, { backgroundColor: colors.primarySoft, opacity: pressed ? 0.85 : 1 }]}
            >
              <Ionicons name="bag-add-outline" size={20} color={colors.primary} />
              <Text style={[styles.addText, { color: colors.primary }]}>{t('Add to To buy')}</Text>
            </Pressable>
          ) : null}
        </>
      )}
      {/* Where to buy: never shown for products the user should avoid */}
      {SHOP_LINKS_ENABLED && !match.avoid.length && !match.triggered.length ? (
        <>
          <LabSection style={[styles.section, { color: colors.muted }]}>{t('WHERE TO BUY')}</LabSection>
          <View style={styles.shops}>
            {retailersFor(product).map(r => (
              <Pressable
                key={r.id}
                onPress={() => openRetailer(r, product)}
                style={({ pressed }) => [styles.shop, { borderColor: colors.border, ...glassCard(colors), opacity: pressed ? 0.8 : 1 }]}
              >
                <Text style={[GTYPE.caption, { color: colors.text, ...GFW('700') }]}>{r.name}</Text>
                <Ionicons name="open-outline" size={13} color={colors.muted} />
              </Pressable>
            ))}
          </View>
          <Text style={[GTYPE.caption, { color: colors.muted, marginTop: SPACING.sm, lineHeight: 17 }]}>
            {t('Skynkod may earn a small commission when you buy through these links. It never changes our verdicts.')}
          </Text>
        </>
      ) : null}

      <View style={{ height: SPACING.lg }} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  decision: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: SPACING.lg, marginBottom: SPACING.md },
  decisionRow: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' },
  decisionFoot: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: SPACING.md, paddingTop: SPACING.md },
  decisionFootAlone: { borderTopWidth: 0, marginTop: 0, paddingTop: 0 },
  altCard: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, borderRadius: 20, padding: SPACING.lg, marginTop: SPACING.md },
  hero: { flexDirection: 'row', gap: SPACING.lg, alignItems: 'center' },
  image: { width: 96, height: 96, borderRadius: RADIUS.md, backgroundColor: '#FFFFFF' },
  noImage: { alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 20, ...GFW('700'), letterSpacing: -0.3, marginTop: 2 },
  matchCard: { borderRadius: RADIUS.lg, padding: SPACING.lg, marginTop: SPACING.xl, gap: SPACING.sm },
  matchHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginBottom: 4 },
  matchScore: { fontSize: 32, ...GFW('800'), letterSpacing: -1 },
  reason: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  avoidCard: { borderRadius: RADIUS.lg, padding: SPACING.lg, marginTop: SPACING.md },
  avoidHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  altRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginTop: SPACING.sm },
  altChip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  triggerCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIUS.md, padding: SPACING.lg, marginBottom: SPACING.sm },
  levelChip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  levelText: { fontSize: 11, ...GFW('700') },
  shops: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  shop: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  section: { fontSize: 12, ...GFW('700'), letterSpacing: 0.8, marginTop: SPACING.xl, marginBottom: SPACING.xs },
  ingredient: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: SPACING.md, borderBottomWidth: StyleSheet.hairlineWidth },
  addButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, height: 52, borderRadius: RADIUS.md, marginTop: SPACING.md },
  secondaryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, height: 52, borderRadius: RADIUS.md, marginTop: SPACING.sm },
  statusBar: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, borderRadius: RADIUS.md, padding: SPACING.lg, marginTop: SPACING.xl },
  addText: { color: '#FFFFFF', fontSize: 16, ...GFW('600') },
})
