import React, { useCallback, useEffect, useState } from 'react'
import { View, Text, Switch, Pressable, StyleSheet, Alert } from 'react-native'
import * as WebBrowser from 'expo-web-browser'
import { Ionicons } from '@expo/vector-icons'
import { Screen, Card, LoadingView, EmptyState, useColors } from '../components/ui'
import { useFocusEffect } from '@react-navigation/native'
import { useAuth } from '../utils/AuthContext'
import { useT, useLanguage } from '../utils/LanguageContext'
import { getUserProfile, updateUserProfile } from '../utils/supabase'
import { logError } from '../utils/errorLogger'
import { setAnalyticsOff } from '../utils/analytics'
import { SPACING } from '../utils/theme'
import { exportMyData, isDiscreet, setDiscreet, isLockOn, canLock, setLock } from '../utils/privacy'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from '../utils/supabase'
import { refreshIfRekod } from '../utils/rekod'
import { listMemories, deleteMemory, deleteAllMemories } from '../utils/koda-tools'
import { GTYPE } from '../components/glossy'
import FeatureIcon from '../components/FeatureIcon'

const OFFERS_ENABLED = false
// Health answers kept in skin_profile (the sensitive questions of the sign-up).
const HEALTH_KEYS = ['conditions', 'meds', 'avoid', 'pregnancy', 'rxPlan', 'medsOther', 'retinolOk', 'menopause', 'acneTypes', 'suspected']

const PRIVACY_URL = 'https://skynkod.com/privacy'
const TERMS_URL = 'https://skynkod.com/terms'

// GDPR: every optional consent can be withdrawn as easily as it was given.
export default function PrivacyScreen({ navigation }) {
  const colors = useColors()
  const t = useT()
  const { language } = useLanguage()
  const { user } = useAuth()
  const [profile, setProfile] = useState(null)
  const [discreet, setDiscreetOn] = useState(false)
  const [lock, setLockOn] = useState(false)
  const [lockable, setLockable] = useState(false)
  const [exporting, setExporting] = useState(false)

  // Reloaded each time the page shows, so a withdrawal never writes back an old copy;
  // offline, a way to try again instead of an endless spinner (bug hunt 2026-12-01).
  const [failed, setFailed] = useState(false)
  const loadProfile = useCallback(() => {
    if (!user?.id) return
    setFailed(false)
    getUserProfile(user.id).then(r => (r ? setProfile(r) : setFailed(true))).catch(error => { setFailed(true); logError('Privacy_load', error) })
  }, [user?.id])
  useFocusEffect(loadProfile)
  useEffect(() => {
    if (!user?.id) return
    isDiscreet(user.id).then(setDiscreetOn)
    isLockOn().then(setLockOn)
    canLock().then(setLockable).catch(() => setLockable(false))
  }, [user?.id])

  // Koda's memories, read each time the page shows.
  const [memories, setMemories] = useState(null)
  useFocusEffect(useCallback(() => { if (user?.id) listMemories(user.id).then(setMemories).catch(() => setMemories([])) }, [user?.id]))
  const forget = async (m) => {
    try { await deleteMemory(m.id); setMemories(list => (list || []).filter(x => x.id !== m.id)) } catch { Alert.alert(t('Error'), t('Check your connection and try again.')) }
  }
  const forgetAll = () => Alert.alert(t('Delete everything Koda remembers?'), t('Koda will start again from what your profile says.'), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: async () => { try { await deleteAllMemories(user.id); setMemories([]) } catch { Alert.alert(t('Error'), t('Check your connection and try again.')) } } },
  ])

  if (!profile && failed) return <Screen back><EmptyState icon="cloud-offline-outline" title={t('Couldn’t load your profile')} description={t('Check your connection and try again.')} action={t('Try again')} onAction={loadProfile} actionVariant="primary" /></Screen>
  if (!profile) return <LoadingView />

  // A copy of all her data, right away, as a file she can keep or send.
  const askData = async () => {
    if (exporting) return
    setExporting(true)
    try {
      await exportMyData(user.id, t('My Skynkod data'))
    } catch (error) {
      await logError('PrivacyScreen_export', error)
      Alert.alert(t('Something went wrong'), t('Please try again.'))
    } finally {
      setExporting(false)
    }
  }

  const toggleDiscreet = (on) => {
    const apply = async () => {
      try {
        await setDiscreet(user.id, on)
        setDiscreetOn(on)
        if (on) setProfile(p => ({ ...p, analytics_off: true, first_name: null, birth_date: null }))
      } catch (error) {
        await logError('PrivacyScreen_discreet', error)
        Alert.alert(t('Error'), t("Couldn't save your choice. Try again."))
      }
    }
    if (!on) return apply()
    Alert.alert(t('Turn on discreet mode?'), t('Your first name and date of birth are erased, usage statistics are turned off, and your conversations with Koda are no longer kept (past ones are deleted). Your email stays, only so you can sign in.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Turn on'), onPress: apply },
    ])
  }

  const toggleLock = async (on) => {
    const ok = await setLock(on, on ? t('Lock Skynkod with Face ID') : t('Turn off the lock'), t('Use passcode')).catch(() => false)
    if (ok) setLockOn(on)
  }

  const save = async (changes) => {
    const previous = profile
    setProfile({ ...profile, ...changes })
    const ok = await updateUserProfile(user.id, changes)
    if (!ok) {
      setProfile(previous)
      await logError('PrivacyScreen_save', new Error('Consent not saved'), {}, 'warn')
      Alert.alert(t('Error'), t("Couldn't save your choice. Try again."))
    }
  }

  // Usage statistics are on by default; turning them off stops them at once.
  const setImprove = async (on) => {
    setProfile(p => ({ ...p, analytics_off: !on }))
    try {
      await setAnalyticsOff(!on)
    } catch (error) {
      setProfile(p => ({ ...p, analytics_off: on }))
      await logError('PrivacyScreen_analytics', error, {}, 'warn')
      Alert.alert(t('Error'), t("Couldn't save your choice. Try again."))
    }
  }

  // Withdrawing health consent also erases the sensitive answers.
  const setHealth = (on) => {
    if (on) return save({ consent_health_at: new Date().toISOString() })
    Alert.alert(
      t('Stop using sensitive skin information?'),
      t('Your skin conditions, acne type, allergies, pregnancy and menopause answers will be deleted, and your advice will be less personal.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Stop and delete'),
          style: 'destructive',
          // Rekod is rebuilt without the deleted answers.
          // Menopause sits in skin_profile and is health data too (Lita, 2026-11-09).
          // Every health answer goes, in the columns and in skin_profile, read fresh so her newer answers stay (bug hunt 2026-12-01).
          onPress: async () => {
            const fresh = (await getUserProfile(user.id).catch(() => null)) || profile
            const sp = { ...(fresh.skin_profile || {}) }
            for (const k of HEALTH_KEYS) delete sp[k]
            await save({ consent_health_at: null, acne_types: [], skin_conditions: [], avoid_ingredients: [], pregnancy: null, skin_profile: { ...sp, menopause: null, suspected: [] } })
            refreshIfRekod(user.id).catch(() => {})
            // Koda's health memories go with the consent.
            deleteAllMemories(user.id, 'health').then(() => listMemories(user.id).then(setMemories)).catch(() => {})
          },
        },
      ]
    )
  }

  // Dekod's consent can be withdrawn here (audit 3); her saved results can go too.
  const setDekod = (on) => {
    if (on) {
      const at = new Date().toISOString()
      AsyncStorage.setItem(`dekod_consent_${user.id}`, at).catch(() => {})
      return save({ consent_dekod_at: at })
    }
    const stop = async (erase) => {
      await AsyncStorage.removeItem(`dekod_consent_${user.id}`).catch(() => {})
      await save({ consent_dekod_at: null })
      if (erase) {
        const { error } = await supabase.from('dekod_results').delete().eq('user_id', user.id)
        if (error) { logError('PrivacyScreen_dekodErase', error, {}, 'warn'); Alert.alert(t('Error'), t('Please try again.')) }
      }
    }
    Alert.alert(t('Stop Dekod?'), t('Dekod won’t analyse any new photo. Your past results can stay in your account or be deleted now.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Stop, keep my results'), onPress: () => stop(false) },
      { text: t('Stop and delete my results'), style: 'destructive', onPress: () => stop(true) },
    ])
  }

  const date = iso => (iso ? new Date(iso).toLocaleDateString(language, { day: 'numeric', month: 'long', year: 'numeric' }) : null)

  const Row = ({ title, subtitle, value, onChange, last }) => (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      <View style={{ flex: 1 }}>
        <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{title}</Text>
        <Text style={[GTYPE.caption, { color: colors.textSecondary, marginTop: 2, lineHeight: 17 }]}>{subtitle}</Text>
      </View>
      <Switch value={!!value} onValueChange={onChange} trackColor={{ true: colors.primary }} />
    </View>
  )

  return (
    <Screen back title={t('Privacy')} subtitle={t('Your data, your choice')}>
      <Card padded={false} style={{ paddingHorizontal: SPACING.lg }}>
        <Row
          title={t('Sensitive skin information')}
          subtitle={t('Skin conditions, acne type, allergies, pregnancy and menopause, used only to personalise your advice.')}
          value={profile.consent_health_at}
          onChange={setHealth}
        />
        <Row
          title={t('Dekod skin scan')}
          subtitle={t('Your selfie is sent to Anthropic for the analysis. Skynkod only keeps the result, in your account.')}
          value={profile.consent_dekod_at}
          onChange={setDekod}
        />
        <Row
          title={t('Help improve Skynkod')}
          subtitle={t('Counts which screens and features you use, and reports errors. Never what you write in your journal or to Koda.')}
          value={!profile.analytics_off}
          onChange={setImprove}
          last={!OFFERS_ENABLED}
        />
      </Card>

      <Card padded={false} style={{ paddingHorizontal: SPACING.lg, marginTop: SPACING.xl }}>
        <Row
          title={t('Discreet mode')}
          subtitle={t('No first name or date of birth, no statistics, Koda conversations not kept.')}
          value={discreet}
          onChange={toggleDiscreet}
          last={!lockable}
        />
        {lockable ? (
          <Row
            title={t('Lock with Face ID')}
            subtitle={t('Nobody else can open your skin journal on this phone.')}
            value={lock}
            onChange={toggleLock}
            last
          />
        ) : null}
        {/* Brand offers come back once real offers exist. */}
        {OFFERS_ENABLED ? (
          <Row
            title={t('Offers and product tests')}
            subtitle={t('Offers from brands, without them knowing who you are.')}
            value={profile.consent_offers}
            onChange={v => save({ consent_offers: v })}
            last
          />
        ) : null}
      </Card>

      {/* What Koda remembers (Lita, 2026-12-01): every memory visible, each one deletable */}
      <Card style={{ marginTop: SPACING.xl }}>
        <Text style={[GTYPE.bodyStrong, { color: colors.text }]}>{t('What Koda remembers')}</Text>
        <Text style={[GTYPE.caption, { color: colors.muted, marginTop: 4, lineHeight: 18 }]}>{t('Things you told Koda that matter for your skin, so you don’t have to repeat them. Delete any of them anytime.')}</Text>
        {memories === null ? null : memories.length ? (
          <>
            {memories.map(m => (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.md }}>
                <Text style={[GTYPE.caption, { color: colors.text, flex: 1, lineHeight: 18 }]}>{m.fact}</Text>
                <Pressable onPress={() => forget(m)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Delete')}>
                  <Ionicons name="trash-outline" size={18} color={colors.muted} />
                </Pressable>
              </View>
            ))}
            <Pressable onPress={forgetAll} hitSlop={8} style={{ marginTop: SPACING.lg }} accessibilityRole="button">
              <Text style={[GTYPE.caption, { color: colors.danger, fontWeight: '700' }]}>{t('Delete everything Koda remembers')}</Text>
            </Pressable>
          </>
        ) : (
          <Text style={[GTYPE.caption, { color: colors.muted, marginTop: SPACING.md }]}>{t('Nothing yet.')}</Text>
        )}
      </Card>

      <Text style={[GTYPE.caption, { color: colors.muted, marginTop: SPACING.lg, lineHeight: 18 }]}>
        {profile.consent_terms_at
          ? t('You accepted the terms of use and privacy policy on {date}.', { date: date(profile.consent_terms_at) })
          : t("You haven't accepted the terms of use yet.")}
        {' '}{t('We never sell your personal data.')}
      </Text>

      <Card padded={false} style={{ paddingHorizontal: SPACING.lg, marginTop: SPACING.xl }}>
        {[
          { icon: 'document-text-outline', title: t('Privacy policy'), onPress: () => WebBrowser.openBrowserAsync(PRIVACY_URL) },
          { icon: 'reader-outline', title: t('Terms of use'), onPress: () => WebBrowser.openBrowserAsync(TERMS_URL) },
          { icon: 'download-outline', title: t('Get a copy of my data'), onPress: askData },
          { icon: 'trash-outline', title: t('Delete my account and data'), onPress: () => navigation.navigate('Settings') },
        ].map((item, idx, arr) => (
          <Pressable
            key={item.title}
            onPress={item.onPress}
            style={[styles.link, idx < arr.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
          >
            <FeatureIcon name={item.icon} size={20} color={colors.textSecondary} />
            <Text style={[GTYPE.body, { color: colors.text, flex: 1 }]}>{item.title}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        ))}
      </Card>
    </Screen>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: SPACING.lg },
  link: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: SPACING.lg },
})
