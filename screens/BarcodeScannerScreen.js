import React, { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Alert, Animated, Easing } from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useIsFocused, useFocusEffect } from '@react-navigation/native'
import { Screen, Button, EmptyState, useColors } from '../components/ui'
import { useT } from '../utils/LanguageContext'
import { lookupBarcode } from '../utils/catalog'
import { takeIngredientPhoto, readIngredientPhoto } from '../utils/contributions'
import { logError } from '../utils/errorLogger'
import { requestProduct } from '../utils/community-data'
import { track } from '../utils/analytics'
import { SPACING, RADIUS } from '../utils/theme'
import { GTYPE, GFW } from '../components/glossy'

// Full-screen camera that reads a product barcode and opens its page.
export default function BarcodeScannerScreen({ navigation, route }) {
  const colors = useColors()
  const t = useT()
  const insets = useSafeAreaInsets()
  const isFocused = useIsFocused()
  const [permission, requestPermission] = useCameraPermissions()
  const [status, setStatus] = useState('scanning') // scanning | looking | notFound | error | reading | retake | readError
  const busy = useRef(false)
  // Ready to scan again only once she is back on the scanner (bug hunt 2026-12-01).
  useFocusEffect(useCallback(() => { busy.current = false }, []))
  const [unknown, setUnknown] = useState(null) // { barcode, brandHint, suggestion }
  // What went wrong with a photo of the ingredient list: a retake tip, or why it couldn't be read.
  const [readNote, setReadNote] = useState(null)
  // Free users' 3 photos of the week are used: the way on is Premium.
  const [limitHit, setLimitHit] = useState(false)
  // A pink light sweeps the frame while it looks for a barcode; the frame turns pink once one is read (as on skynkod.com).
  const laser = useRef(new Animated.Value(0)).current
  const found = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (status !== 'scanning') return
    laser.setValue(0)
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(laser, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(laser, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]))
    loop.start()
    return () => loop.stop()
  }, [status, laser])
  useEffect(() => {
    Animated.spring(found, { toValue: status === 'looking' ? 1 : 0, friction: 6, useNativeDriver: false }).start()
  }, [status, found])

  const onScanned = async ({ data }) => {
    if (busy.current) return
    busy.current = true
    setStatus('looking')
    const result = await lookupBarcode(data)
    if (result.product || result.notFound) track('scan', { found: !!result.product })
    if (result.product) {
      setStatus('scanning')
      // busy stays on: no second read while the next page opens (bug hunt 2026-12-01)
      // Opened from the routine builder: the product goes straight into the step.
      const pickFor = route?.params?.pickFor
      if (pickFor) {
        navigation.setParams({ pickFor: undefined })
        navigation.navigate('RoutineBuilder', { picked: { ...pickFor, product: result.product } }, { merge: true })
      } else {
        navigation.navigate('Product', { id: result.product.id, product: result.product, fromScan: Date.now() })
      }
      return
    }
    if (result.notFound) {
      setUnknown({ barcode: data, brandHint: result.brandHint, suggestion: result.suggestion })
      requestProduct('barcode', data).catch(() => {})
    }
    setStatus(result.notFound ? 'notFound' : 'error')
  }

  const scanAgain = () => {
    busy.current = false
    setUnknown(null)
    setReadNote(null)
    setLimitHit(false)
    setStatus('scanning')
  }

  // A photo of the ingredient list (Lita, 30 Nov 2026): Claude reads it, the
  // product page shows at once whether it suits this skin, and the list joins the
  // contributions. After an unknown barcode, or for a product with no barcode.
  const photographIngredients = async () => {
    const before = status
    busy.current = true
    try {
      const photo = await takeIngredientPhoto()
      if (photo?.denied) {
        if (before === 'scanning') busy.current = false
        return Alert.alert(t('Allow the camera'), t('Allow camera access in your settings to add photos.'))
      }
      if (!photo?.base64) {
        if (before === 'scanning') busy.current = false
        return
      }
      setStatus('reading')
      const result = await readIngredientPhoto({ base64: photo.base64, barcode: unknown?.barcode, suggestion: unknown?.suggestion })
      if (result.product) {
        track('ingredients_photo', { barcode: !!unknown?.barcode, saved: result.saved, published: result.published })
        scanAgain()
        busy.current = true // reset when the scanner is back in focus (bug hunt 2026-12-01)
        navigation.navigate('Product', { id: result.product.id || undefined, product: result.product, fromScan: Date.now(), photo: { saved: result.saved, published: result.published } })
        return
      }
      if (result.retake) {
        setReadNote(result.retake)
        setStatus('retake')
        return
      }
      if (!['daily_limit', 'weekly_limit'].includes(result.error)) await logError('Scanner_ingredients', new Error(result.error), {}, 'warn')
      setReadNote(
        result.error === 'weekly_limit' ? t('You’ve used your 3 free ingredient photos this week. They come back on Monday, or up to 10 a day with Premium.')
          : result.error === 'daily_limit' ? t('You’ve read 10 ingredient lists today. Come back tomorrow for more.')
          : t('Check your connection and try again.'))
      setLimitHit(result.error === 'weekly_limit')
      setStatus('readError')
    } catch (error) {
      await logError('Scanner_ingredients', error, {}, 'warn')
      setReadNote(t('Check your connection and try again.'))
      setStatus('readError')
    }
  }

  if (!permission) return <Screen back />
  if (!permission.granted) {
    return (
      <Screen back>
        <EmptyState
          icon="camera-outline"
          title={t('Allow the camera')}
          description={t('Skynkod needs your camera to read product barcodes.')}
          action={t('Allow camera')}
          onAction={requestPermission}
          // The only way on from here: the main (mauve) button, not a pale one (audit 2026-11-09).
          actionVariant="primary"
        />
      </Screen>
    )
  }

  return (
    <View style={styles.flex}>
      {isFocused ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
          onBarcodeScanned={status === 'scanning' ? onScanned : undefined}
        />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + SPACING.sm }]}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.round} accessibilityLabel={t('Back')}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.title}>{t('Scan Product')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.frameWrap} pointerEvents="none">
        <Animated.View style={[styles.frame, {
          borderColor: found.interpolate({ inputRange: [0, 1], outputRange: ['rgba(255,255,255,0.9)', '#F2A5C4'] }),
          transform: [{ scale: found.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }],
        }]}>
          {status === 'scanning' ? (
            <Animated.View style={[styles.laser, { transform: [{ translateY: laser.interpolate({ inputRange: [0, 1], outputRange: [12, 146] }) }] }]} />
          ) : null}
        </Animated.View>
        <Text style={styles.hint}>{t('Align the barcode in the frame')}</Text>
      </View>

      {/* No barcode (or a product from abroad): its ingredient list is enough. */}
      {status === 'scanning' ? (
        <View style={[styles.noBarcodeWrap, { bottom: insets.bottom + SPACING.xl }]}>
          <Pressable onPress={photographIngredients} style={styles.noBarcode} accessibilityRole="button">
            <Ionicons name="camera-outline" size={18} color="#FFFFFF" />
            <Text style={styles.noBarcodeText}>{t('No barcode? Photograph the ingredients')}</Text>
          </Pressable>
        </View>
      ) : null}

      {status !== 'scanning' ? (
        <View style={[styles.sheet, { backgroundColor: colors.bg, paddingBottom: insets.bottom + SPACING.lg }]}>
          {status === 'looking' ? (
            <View style={styles.sheetRow}>
              <ActivityIndicator color={colors.primary} />
              <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t('Looking up this product…')}</Text>
            </View>
          ) : status === 'reading' ? (
            <View style={styles.sheetRow}>
              <ActivityIndicator color={colors.primary} />
              <Text style={[GTYPE.bodyStrong, { color: colors.text, flex: 1 }]}>{t('Koda is reading the ingredient list…')}</Text>
            </View>
          ) : status === 'retake' || status === 'readError' ? (
            <>
              <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>
                {status === 'retake' ? t('We couldn’t read the whole list') : limitHit ? t('No photos left this week') : t('Couldn’t read the photo')}
              </Text>
              <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 4, lineHeight: 18 }]}>{t(readNote || '')}</Text>
              {limitHit ? (
                <Button title={t('See Premium')} icon="diamond-outline" onPress={() => { scanAgain(); navigation.navigate('Premium') }} style={{ marginTop: SPACING.lg }} />
              ) : (
                <Button title={t('Take the photo again')} icon="camera-outline" onPress={photographIngredients} style={{ marginTop: SPACING.lg }} />
              )}
              <Button title={t('Scan again')} variant="secondary" onPress={scanAgain} style={{ marginTop: SPACING.sm }} />
            </>
          ) : (
            <>
              <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>
                {status === 'notFound' ? t("We don't know this product yet") : t("Couldn't look up this product")}
              </Text>
              <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 4 }]}>
                {status === 'notFound'
                  ? [
                      unknown?.suggestion?.name
                        ? t('It looks like {product}.', { product: [unknown.suggestion.brand, unknown.suggestion.name].filter(Boolean).join(' ') })
                        : unknown?.brandHint ? t('It looks like a {brand} product.', { brand: unknown.brandHint }) : null,
                      t('Photograph its ingredient list: Koda tells you if it suits your skin, and it helps add the product for everyone.'),
                    ].filter(Boolean).join(' ')
                  : t('Check your connection and try again.')}
              </Text>
              {status === 'notFound' ? (
                <Button title={t('Photograph the ingredients')} icon="camera-outline" onPress={photographIngredients} style={{ marginTop: SPACING.lg }} />
              ) : null}
              {status === 'notFound' ? (
                <Button
                  title={t('Find it in our list')}
                  variant="secondary"
                  icon="search"
                  onPress={() => {
                    scanAgain()
                    navigation.navigate('Search', { linkBarcode: unknown.barcode, query: unknown.brandHint || '' })
                  }}
                  style={{ marginTop: SPACING.sm }}
                />
              ) : null}
              <Button title={t('Scan again')} variant="secondary" onPress={scanAgain} style={{ marginTop: SPACING.sm }} />
            </>
          )}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#000000' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.lg },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#FFFFFF', fontSize: 17, ...GFW('600') },
  frameWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { width: '72%', height: 170, borderRadius: RADIUS.lg, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
  laser: { position: 'absolute', left: '6%', right: '6%', top: 0, height: 2, borderRadius: 2, backgroundColor: '#F2A5C4', shadowColor: '#F2A5C4', shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
  hint: { color: '#FFFFFF', marginTop: SPACING.lg, fontSize: 14, ...GFW('500') },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: SPACING.xl },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  noBarcodeWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  noBarcode: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: 10, paddingHorizontal: SPACING.lg, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.45)' },
  noBarcodeText: { color: '#FFFFFF', fontSize: 14, ...GFW('600') },
})
