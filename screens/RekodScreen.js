import React, { useCallback, useRef, useState } from 'react'
import { markAsked } from '../utils/ask-pace'
import { View, Text, Pressable, StyleSheet, Alert, ScrollView, ActivityIndicator, Modal, TextInput } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import Svg, { Circle } from 'react-native-svg'
import { useAuth } from '../utils/AuthContext'
import { canStepUp, freeToFinish, SKIPPED_HOLD, goalsOf } from '../utils/rekod-schedule'
import { useT } from '../utils/LanguageContext'
import { useSkinProfile } from '../utils/useSkinProfile'
import KodaFindSheet from '../components/KodaFindSheet'
import { getEntriesBetween } from '../utils/journal-day'
import { getCheckInStatus } from '../utils/skin-tracking'
import { getUserRoutines } from '../utils/routines-service'
import { describeDays } from '../utils/routine-checks'
import { logError } from '../utils/errorLogger'
import { track } from '../utils/analytics'
import { searchProducts, getMyProducts, getProductsByIds, addToMyProducts } from '../utils/catalog'
import { getUserProfile, updateUserProfile } from '../utils/supabase'
import { SPACING, livePalette, liveStyles } from '../utils/theme'
import { useTheme } from '../utils/ThemeContext'
import { getDekodResults, recentScan, goalsFromDekod, compareScans, checkInFromDekod, averagePoints, startPoints } from '../utils/dekod'
import { KodaFace } from '../components/Koda'
import { isIntroHidden } from '../components/PremiumSpace'
import { usePremium } from '../components/PremiumLock'
import { rekodPremium, openPeriod, PAYWALL_STARTS } from '../utils/premium'
import { getActivePlan } from '../utils/emergency-state'
import { skinDay } from '../utils/skin-day'
import { isReactiveState, stateLabel, currentSkinState, REACTIVE as REACTIVE_STATES } from '../utils/skin-state'
import { prioritiesOf } from '../utils/skin-quiz'
import { syncSmartReminders } from '../utils/notifications'
import { GTYPE, GFW, glassBubble, GlossyFill, PageBackdrop, glassCard, LabSection } from '../components/glossy'
import FeatureIcon from '../components/FeatureIcon'
import {
  GOALS, NIGHTS, nightInfo, goalOf, goalsTitle, weekOf, weekPattern, checkInDue,
  buildRekodRoutine, getRekodPlan, startRekod, ownActives, midReviewDue, recordCheckIn, leaveRekod, pauseRekod, resumeRekod, isReactive, patternFromRoutine, isPurgingNow,
  findSafeAlternative, stepWithProduct, replaceRoutineStep, refreshRekodRoutine,
  decideStep, stepId, saveRekodPlan, projectRekod, programmeFinished, startMaintenance,
  conflictWith, planWeeks, planWhy, extendRekod, restorePreviousRoutine, regularityOf, eveningsDone, endAdvice, optionsForStep,
  nightCounts, retinolChoice, RETINOID_RUNGS, retinoidRung, stepUpReady, applyStepUp, stepUpLater, treatmentOf,
} from '../utils/rekod'

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
// Each goal's issue sheet (utils/encyclopedia/conditions.js).
const GOAL_CONDITION = { clear: 'inflammatory-acne', spots: 'pih', antiaging: 'fine-lines', glow: 'dullness', pores: 'enlarged-pores', calm: 'sensitive-skin', hydration: 'dehydrated-skin' }
const LEVEL_LABEL = { none: 'None seen', light: 'A little', visible: 'Visible' } // words that fit any sign in French: "Rougeurs : Rien → Un peu" (audit 2026-12-02)
// Her goals' titles in her language ("Clear skin · Glow").
const goalsTitleT = (t, plan) => goalsTitle(plan).split(' · ').map(g => t(g)).join(' · ')
// A week's change in the full plan: 'Retinol: 3 nights' is too short for the
// dictionary's sentence patterns, so it is read here.
const tChange = (t, text) => {
  const m = /^(.+): (\d+) nights$/.exec(text)
  return m ? t('{name}: {n} nights', { name: t(m[1]), n: m[2] }) : t(text)
}
// A text made of several sentences (a step's why and its tips): each sentence
// is translated when the whole text isn't in the dictionary.
const tSentences = (t, text) => {
  if (!text) return text
  const whole = t(text)
  if (whole !== text) return whole
  const parts = text.split(/(?<=[.!?])\s+(?=[A-Z])/)
  return parts.length > 1 ? parts.map(p => t(p)).join(' ') : text
}
const REACTIVE = ['Rosacea', 'Eczema', 'Perioral dermatitis', 'Sensitivity']

// Light and calm like the rest of the app (Lita, 2026-10-23); deep plum marks
// what is Premium.
const C = livePalette({ plum: ['#5E3F56', '#E8D6E1'] })

function Shell({ navigation, overline, title, subtitle, footer, children, onBack, scroll = true }) {
  const bar = <ShellBar navigation={navigation} onBack={onBack} />
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: C.solid || C.bg }}>
<PageBackdrop />
      {/* The text slid under the fixed title bar (audit 2026-12-02): on Rekod's own page the bar
          scrolls away with it; inside its steps it stays, for the back arrow, on the page's colour. */}
      {scroll && !onBack ? null : bar}
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingBottom: SPACING.xxxl }} showsVerticalScrollIndicator={false}>
          {onBack ? null : bar}
          <View style={{ paddingHorizontal: SPACING.xl }}>
          {overline ? <Text style={[GTYPE.overline, { color: C.primary }]}>{overline}</Text> : null}
          {title ? <Text style={[styles.title, { color: C.text }]}>{title}</Text> : null}
          {subtitle ? <Text style={[GTYPE.body, { color: C.muted, marginTop: 4 }]}>{subtitle}</Text> : null}
          {children}
          </View>
        </ScrollView>
      ) : <View style={[styles.scroll, { flex: 1 }]}>{children}</View>}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  )
}

function ShellBar({ navigation, onBack }) {
  const t = useT()
  return (
      <View style={[styles.topBar, onBack && { backgroundColor: C.solid || C.bg, zIndex: 2 }]}>
        {/* Rekod is a tab now: a back arrow only inside its own steps */}
        {onBack ? (
          <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Back')}>
            <Ionicons name="chevron-back" size={26} color={C.text} />
          </Pressable>
        ) : <View style={{ width: 26 }} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Ionicons name="diamond" size={12} color={C.plum} />
          {/* Version 1: Premium is offered to everyone until the paywall starts (Lita, 2026-11-30) */}
          <Text style={[GTYPE.overline, { color: C.plum }]}>Rekod · Premium{openPeriod() ? ` · ${t('free until Feb 17')}` : ''}</Text>
        </View>
        {/* A way out inside its steps only: at the tab's own page the tab bar is the way (Lita, 2026-11-09) */}
        {onBack ? (
          <Pressable onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'))} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')}>
            <Ionicons name="close" size={24} color={C.text} />
          </Pressable>
        ) : <View style={{ width: 24 }} />}
      </View>
  )
}

function RButton({ title, onPress, loading, disabled, outline, small, style }) {
  const t = useT()
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button" style={({ pressed }) => [
      styles.rbutton, small && { height: 40 },
      outline ? { borderWidth: 1, borderColor: C.primary } : { backgroundColor: C.primary, overflow: 'hidden' },
      (pressed || disabled) && { opacity: 0.7 }, style,
    ]}>
      {outline ? null : <GlossyFill />}
      {loading ? <ActivityIndicator color={outline ? C.primary : C.onPrimary} /> : <Text style={[GTYPE.bodyStrong, { color: outline ? C.primary : C.onPrimary, ...GFW('700'), fontSize: small ? 13 : 15 }]}>{t(title)}</Text>}
    </Pressable>
  )
}

const Loading = ({ label }) => {
  const t = useT()
  return (
  <View style={{ flex: 1, backgroundColor: C.solid || C.bg, alignItems: 'center', justifyContent: 'center', gap: SPACING.md }}>
<PageBackdrop />
    {/* A real wait (building her Rekod): Koda works on it; a short load keeps the spinner (Lita, 2026-11-09). */}
    {label ? <KodaFace mood="curious" size={72} float /> : <ActivityIndicator color={C.primary} size="large" />}
    {label ? <Text style={[GTYPE.caption, { color: C.muted }]}>{t(label)}</Text> : null}
  </View>
  )
}

// Evidence badge shown on a routine step (see docs/rekod/regles-rekod.html).
// Hidden until a dermatologist has reviewed the rules (Lita, 2026-12-02).
const PROVEN = []

export default function RekodScreen({ navigation }) {
  useTheme() // redraws in the colours of the mode on screen
  const t = useT()
  const dayLetters = t('M T W T F S S').split(' ')
  const colors = C
  const { user } = useAuth()
  // The explanation and the quiz are free; her personal routine and plan are Premium.
  const premiumNow = usePremium()
  const profile = useSkinProfile(user?.id)
  const [plan, setPlan] = useState(undefined)
  // A programme begun during the free period stays Premium to its end (Lita, 2026-12-02).
  const premium = premiumNow === false && plan && freeToFinish(plan, PAYWALL_STARTS) ? true : premiumNow
  // A network error never looks like "no Rekod yet" (audit 2026-11-30): it would offer the quiz and restart her plan.
  const [loadFailed, setLoadFailed] = useState(false)
  const [routine, setRoutine] = useState(null)
  const [answers, setAnswers] = useState({})
  const [step, setStep] = useState('intro') // intro | goals | sensitive | expRet | expAcid | products | preview
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [own, setOwn] = useState(null) // { period, index } while choosing her own product
  const [sheet, setSheet] = useState(null) // { period, idx }: a step's details
  const [checkOpen, setCheckOpen] = useState(false)
  // The halfway review (Rekod v2): goal by goal, what changed so far.
  const [midResults, setMidResults] = useState({})
  // Her evenings this week, read when the review opens: "All good" says honestly if the pace stays (Lita, 2026-12-02).
  const [skippedWeek, setSkippedWeek] = useState(false)
  React.useEffect(() => {
    if (checkOpen && user?.id && plan) eveningsDone(user.id, plan).then(n => setSkippedWeek(SKIPPED_HOLD(n))).catch(() => setSkippedWeek(false))
  }, [checkOpen])
  const [scans, setScans] = useState([]) // Dekod scans, newest first
  const [reactDays, setReactDays] = useState(0) // days with a reaction in her journal this week
  const [fullOpen, setFullOpen] = useState(false) // the whole programme, week by week
  const [progressOpen, setProgressOpen] = useState(false) // progress since Day 0, folded (Lita, 2026-12-02)
  const [sos, setSos] = useState(null) // a 7-day plan (Emergency mode) running alongside
  const [olderDay0, setOlderDay0] = useState(null) // an older Dekod scan she chose as Day 0
  // End of the programme: her answer to "Do you see a difference?", and how regular she was.
  const [endAnswer, setEndAnswer] = useState(null)
  const [moreChoices, setMoreChoices] = useState(false) // the end: the other choices, folded
  const [endResults, setEndResults] = useState({}) // the end quiz: goal → better | little | same | worse
  const [regularity, setRegularity] = useState(null)
  React.useEffect(() => {
    if (!user?.id || !plan || !programmeFinished(plan)) return
    // Not computed (offline): no figure rather than a false "100%" (audit 2026-12-02).
    regularityOf(user.id, plan).then(setRegularity).catch(() => setRegularity(null))
  }, [user?.id, plan?.startedAt, plan?.maintenance, plan?.extraWeeks])
  const [draft, setDraft] = useState(null) // the plan being previewed, before joining
  // The explanation shows until she hides it; then Rekod opens on the goals.
  const [introHidden, setIntroHidden] = useState(false)
  React.useEffect(() => { if (user?.id) isIntroHidden('rekod', user.id).then(setIntroHidden) }, [user?.id])
  // A purge being followed: "All good" keeps the level (Lita, 2026-10-25).
  const [purging, setPurging] = useState(false)
  useFocusEffect(useCallback(() => { if (user?.id) isPurgingNow(user.id).then(setPurging).catch(() => setPurging(false)) }, [user?.id]))
  // Her skin today, read again each time Rekod opens: a check-in on Home
  // ("irritated") shows here at once, not only after the app restarts.
  const [skinState, setSkinState] = useState(null)
  useFocusEffect(useCallback(() => { if (user?.id) currentSkinState(user.id).then(setSkinState).catch(() => {}) }, [user?.id]))

  // A changed step goes into the saved routine (members) or the preview (before joining).
  const applyStep = async (period, index, step) => {
    if (plan) {
      const steps = await replaceRoutineStep(user.id, period, index, step)
      setRoutine(r => ({ ...r, [period]: steps }))
    } else {
      setPreview(pv => ({ ...pv, [period]: pv[period].map((s, i) => (i === index ? step : s)) }))
    }
  }
  const currentStep = (period, index) => (plan ? routine : preview)?.[period]?.[index]

  const findAlternative = async (period, index) => {
    const step = currentStep(period, index)
    try {
      const alt = await findSafeAlternative(user.id, step)
      if (!alt) {
        Alert.alert(t('No 100% safe alternative yet'), t("We couldn't find a product in our catalogue that is 100% safe for your skin for this step. You can choose a product you know instead."), [
          { text: t('OK'), style: 'cancel' },
          { text: t('Choose my own'), onPress: () => setOwn({ period, index }) },
        ])
        return
      }
      // A fallback that only contains the active with others says so (Lita, 2026-12-01).
      Alert.alert(t('100% safe alternative found'), `${alt.product.brand} ${alt.product.name}${alt.note ? `\n\n${t(alt.label, alt.params)}. ${t(alt.note)}` : ''}`, [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Use it'), onPress: async () => { await applyStep(period, index, await stepWithProduct(user.id, step, alt.product)); track('rekod_alternative', { found: true }) } },
      ])
    } catch (error) {
      await logError('Rekod_alternative', error)
      Alert.alert(t('Something went wrong'), t('Please try again.'))
    }
  }

  // "My product is finished" (Lita, 2026-12-02): the same one again, or another one
  // just as safe for her skin; either way it goes into her To buy list.
  const productFinished = (period, index) => {
    const step = currentStep(period, index)
    if (!step?.product_id) return
    const added = () => Alert.alert(t('Added to your To buy list'), t('Until it arrives, skip this step: the rest of your routine goes on as usual.'))
    const same = async () => {
      try {
        const [product] = await getProductsByIds([step.product_id])
        await addToMyProducts(user.id, product, 'to_buy')
        track('rekod_finished', { choice: 'same' })
        added()
      } catch (error) {
        await logError('Rekod_finished', error)
        Alert.alert(t('Something went wrong'), t('Please try again.'))
      }
    }
    const other = async () => {
      try {
        const alt = await findSafeAlternative(user.id, step)
        if (!alt) return Alert.alert(t('No 100% safe alternative yet'), t('Buy the same one again: it suits your skin.'), [{ text: t('Cancel'), style: 'cancel' }, { text: t('The same again'), onPress: same }])
        Alert.alert(t('100% safe alternative found'), `${alt.product.brand} ${alt.product.name}`, [
          { text: t('Cancel'), style: 'cancel' },
          { text: t('Use it'), onPress: async () => {
            try {
              await applyStep(period, index, await stepWithProduct(user.id, step, alt.product))
              await addToMyProducts(user.id, alt.product, 'to_buy')
              track('rekod_finished', { choice: 'other' })
              added()
            } catch (error) {
              await logError('Rekod_finished', error)
              Alert.alert(t('Something went wrong'), t('Please try again.'))
            }
          } },
        ])
      } catch (error) {
        await logError('Rekod_finished', error)
        Alert.alert(t('Something went wrong'), t('Please try again.'))
      }
    }
    Alert.alert(t('Your product is finished?'), t('Buy the same one again, or take another one just as safe for your skin. It goes into your To buy list.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('The same again'), onPress: same },
      { text: t('Another safe one'), onPress: other },
    ])
  }

  // A flagged step: keep it (and patch test) or take it out of the routine.
  // Her own retinol nights (Lita, 2026-10-27): we advise, she decides.
  const setRetinolNights = async (extraRet) => {
    tap()
    try {
      const next = { ...plan, extraRet, extraRetDropped: false }
      await saveRekodPlan(user.id, next)
      setPlan(next)
      setRoutine(await refreshRekodRoutine(user.id, next))
      syncSmartReminders(user.id)
    } catch (error) {
      logError('Rekod_retinolNights', error)
      Alert.alert(t('Something went wrong'), t('Please try again.'))
    }
  }
  const moreRetinol = () => {
    const advised = nightCounts({ ...plan, extraRet: 0 }).ret
    if (plan.extraRet) return setRetinolNights(plan.extraRet + 1)
    Alert.alert(t('More retinol nights?'), t('We advise {n} a week. More can irritate your skin (redness, peeling) and doesn’t bring results faster. It’s your choice.', { n: advised }), [
      { text: t('Keep {n}', { n: advised }), style: 'cancel' },
      { text: t('Add a night'), onPress: () => setRetinolNights(1) },
    ])
  }

  // The retinoid ladder (Lita, 2026-11-10): Rekod offers the next step, she says when.
  const answerStepUp = async (ready) => {
    tap()
    try {
      const next = ready ? applyStepUp(plan) : stepUpLater(plan)
      await saveRekodPlan(user.id, next)
      setPlan(next)
      if (ready) setRoutine(await refreshRekodRoutine(user.id, next))
      syncSmartReminders(user.id)
      track(ready ? 'rekod_step_up' : 'rekod_step_up_later')
    } catch (error) {
      logError('Rekod_stepUp', error)
      Alert.alert(t('Something went wrong'), t('Please try again.'))
    }
  }

  const decide = async (period, idx, decision) => {
    const target = currentStep(period, idx)
    setSheet(null)
    tap()
    try {
      if (plan) {
        const next = decideStep(plan, period, target, decision)
        await saveRekodPlan(user.id, next)
        setPlan(next)
        setRoutine(await refreshRekodRoutine(user.id, next))
      } else {
        const id = stepId(period, target)
        const key = decision === 'remove' ? 'removed' : 'accepted'
        setAnswers(a => ({ ...a, [key]: [...new Set([...(a[key] || []), id])] }))
        setPreview(pv => ({ ...pv, [period]: decision === 'remove' ? pv[period].filter((_, i) => i !== idx) : pv[period].map((st, i) => (i === idx ? { ...st, accepted: true } : st)) }))
      }
      track('rekod_flagged_step', { decision })
    } catch (error) {
      await logError('Rekod_decide', error)
      Alert.alert(t('Something went wrong'), t('Please try again.'))
    }
  }

  const chooseOwn = async (product) => {
    const { period, index } = own
    setOwn(null)
    try {
      await applyStep(period, index, await stepWithProduct(user.id, currentStep(period, index), product))
      track('rekod_own_product')
    } catch (error) {
      await logError('Rekod_own', error)
      Alert.alert(t('Something went wrong'), t('Please try again.'))
    }
  }

  // Another suggested product for a step (from "Other options").
  const chooseOption = async (period, index, product) => {
    try {
      await applyStep(period, index, await stepWithProduct(user.id, currentStep(period, index), product))
      track('rekod_other_option')
    } catch (error) {
      await logError('Rekod_option', error)
      Alert.alert(t('Something went wrong'), t('Please try again.'))
    }
  }

  const load = useCallback(async () => {
    if (!user?.id) return
    try {
      let p = await getRekodPlan(user.id)
      getActivePlan(user.id).then(setSos).catch(() => setSos(null))
      const dekod = await getDekodResults(user.id).catch(() => [])
      setScans(dekod)
      // Her journal this week, for the review's suggested answer (integration audit).
      getEntriesBetween(user.id, new Date(Date.now() - 7 * 86400000), new Date(Date.now() + 86400000))
        .then(rows => setReactDays(rows.filter(r => isReactiveState(r.skin_state) || (r.skin_conditions || []).some(c => ['Redness', 'Itchiness / Sensitivity', 'Peeling / Flaking'].includes(c))).length))
        .catch(() => setReactDays(0))
      // No Day 0 yet: the first Dekod scan since the start becomes it.
      if (p && !p.baseline) {
        const first = [...dekod].reverse().find(h => new Date(h.created_at) >= new Date(p.startedAt) - 86400000)
        if (first) {
          p = { ...p, baseline: { id: first.id, at: first.created_at, points: first.result?.points } }
          saveRekodPlan(user.id, p).catch(error => logError('Rekod_baseline', error, {}, 'warn'))
        }
      }
      setPlan(p)
      if (p) {
        const res = await getUserRoutines(user.id)
        const latest = type => (res.success ? res.data.find(r => r.type === type)?.steps : null) || []
        setRoutine({ morning: latest('morning'), evening: latest('evening') })
        // Then bring it up to date with the latest safety rules and catalogue
        // (Premium: without it, her routine stays as it is; health changes rebuild it anyway).
        if (await rekodPremium(user.id, p).catch(() => false)) refreshRekodRoutine(user.id, p).then(setRoutine).catch(error => logError('Rekod_refresh', error, {}, 'warn'))
      }
    } catch (error) {
      await logError('Rekod_load', error, {}, 'warn')
      setLoadFailed(true)
    }
  }, [user?.id])
  useFocusEffect(useCallback(() => { load() }, [load]))

  // Up to 3 goals; the first one picked sets the programme's pace. Goals chosen
  // at sign-up are already ticked, and questions already answered aren't asked again.
  const [picked, setPicked] = useState([])
  const [known, setKnown] = useState({})
  React.useEffect(() => {
    if (!user?.id) return
    getUserProfile(user.id).then(row => {
      const sp = row?.skin_profile || {}
      setKnown({ reactivity: sp.reactivity, actives: sp.actives, retExp: sp.retExp, acidExp: sp.acidExp })
      const fromSignup = { clear: 'clear', hydration: 'hydration', even_tone: 'spots', anti_aging: 'antiaging' }
      // Her main then secondary concern lead the goal list (Lita, 2026-10-24).
      const fromConcern = { Acne: 'clear', 'Dark spots': 'spots', 'Fine lines': 'antiaging', Redness: 'calm', Sensitivity: 'calm', Dryness: 'hydration', Dehydration: 'hydration', Dullness: 'glow', 'Large pores': 'pores', Oily: 'pores' }
      const { main, second } = prioritiesOf({ concerns: sp.concerns || row?.skin_concerns || [], priority: sp.priority, secondary: sp.secondary })
      const first = [main, second].map(c => fromConcern[c]).filter(Boolean)
      setPicked(prev => (prev.length ? prev : [...first, ...(row?.skin_goals || []).map(g => fromSignup[g])].filter(Boolean).reduce((list, g) => (list.length < 3 && !conflictWith(list, g) && !list.includes(g) ? [...list, g] : list), [])))
    }).catch(() => {})
  }, [user?.id])
  // What was already known when the quiz started: an answer saved during the
  // quiz no longer removes its question from the count, or from the way back.
  const [quizStart, setQuizStart] = useState(null)
  const [picks, setPicks] = useState({}) // the questions she answered in this quiz
  const asked = quizStart || { reactivity: !!known.reactivity, retExp: !!(known.retExp || known.actives), acidExp: !!(known.acidExp || known.actives) }
  // Rekod v2 (Lita, 2026-12-02): her experience active by active, retinol and acids.
  // What she said before counts; else her own products answer (a retinol or an acid
  // in My products = "a little"); else we ask. No "more retinol or more exfoliation":
  // her goals decide.
  const confirmGoals = async (list = picked) => {
    const own = await ownActives(user.id).catch(() => ({}))
    const retExp = known.retExp || known.actives || (own.ret ? 'some' : null)
    const acidExp = known.acidExp || known.actives || (own.acid ? 'some' : null)
    setQuizStart({ reactivity: !!known.reactivity, retExp: !!retExp, acidExp: !!acidExp })
    setPicks({})
    const reactive = profile?.skin_type === 'Sensitive' || [...(profile?.skin_conditions || []), ...(profile?.skin_concerns || [])].some(c => REACTIVE.includes(c))
    const base = { goal: list[0], goals: list, sensitive: reactive || known.reactivity === 'often', retExp, acidExp, experience: maxExp(retExp, acidExp) }
    setAnswers(base)
    setStep(!known.reactivity ? 'sensitive' : !retExp ? 'expRet' : !acidExp ? 'expAcid' : 'products')
  }

  // The quiz, one question per screen: only what we don't know yet.
  const quizOrder = ['goals', ...(!asked.reactivity ? ['sensitive'] : []), ...(!asked.retExp ? ['expRet'] : []), ...(!asked.acidExp ? ['expAcid'] : []), 'products']
  const quizProgress = (id) => {
    const i = Math.max(0, quizOrder.indexOf(id))
    return (
      <View style={{ marginTop: SPACING.sm }}>
        <Text style={[GTYPE.caption, { color: C.muted, textAlign: 'center' }]}>{i + 1} / {quizOrder.length}</Text>
        <View style={[styles.quizBar, { backgroundColor: C.border }]}><View style={{ width: `${((i + 1) / quizOrder.length) * 100}%`, height: 3, borderRadius: 2, backgroundColor: C.primary }} /></View>
      </View>
    )
  }

  const buildPreview = async (final) => {
    setBusy(true)
    try {
      const draft = { ...final, algo: 2, sensitive: !!final.sensitive || isReactive(profile), reactive: isReactive(profile), level: { none: 0, some: 1, used: 2 }[final.experience] ?? 0, startedAt: new Date().toISOString(), checkins: [] }
      // The built routine tells the preview what the plan holds (pregnancy, steps with no safe product).
      const built = await buildRekodRoutine(user.id, draft, profile)
      setDraft({ ...draft, ...built.flags })
      setPreview(built)
      setStep('preview')
    } catch (error) {
      await logError('Rekod_preview', error)
      Alert.alert(t('Something went wrong'), t('Your programme could not be built. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  // Answers given here also go into the skin profile, so they're never asked twice.
  const remember = async (patch) => {
    try {
      const row = await getUserProfile(user.id)
      await updateUserProfile(user.id, { skin_profile: { ...(row?.skin_profile || {}), ...patch } })
      setKnown(k => ({ ...k, ...patch }))
    } catch (error) { logError('Rekod_remember', error, {}, 'warn') }
  }

  const answer = (key, value) => {
    setPicks(p => ({ ...p, [key]: true }))
    if (key === 'sensitive') remember({ reactivity: value ? 'often' : 'rarely' })
    const next = { ...answers, [key]: value }
    if (key === 'retExp' || key === 'acidExp') {
      next.experience = maxExp(next.retExp, next.acidExp)
      remember({ [key]: value })
    }
    setAnswers(next)
    const at = quizOrder.indexOf(step)
    if (step === 'products') buildPreview(next)
    else setStep(quizOrder[at + 1] || 'products')
  }

  // One tap only: a second "Start my Rekod" would save the Rekod routine as her "before" (audit 2026-12-02).
  const adopting = useRef(false)
  const adopt = async () => {
    if (adopting.current) return
    adopting.current = true
    setBusy(true)
    try {
      const day0 = recentScan(scans) || olderDay0
      const res = await startRekod(user.id, { ...answers, chosen: preview, baseline: day0 ? { id: day0.id, at: day0.created_at, points: day0.result?.points } : null }, profile)
      syncSmartReminders(user.id)
      track('rekod_start', { goal: answers.goal, experience: answers.experience })
      setPlan(res.plan)
      setRoutine(res.routine)
      setStep('intro')
    } catch (error) {
      await logError('Rekod_start', error)
      Alert.alert(t('Something went wrong'), t('Your programme could not be saved. Please try again.'))
    } finally {
      adopting.current = false
      setBusy(false)
    }
  }

  const checkIn = async (value) => {
    setBusy(true)
    try {
      const mid = midReviewDue(plan) && goalsOf(plan).every(g => midResults[g]) ? midResults : null
      const res = await recordCheckIn(user.id, plan, value, profile, mid)
      setMidResults({})
      markAsked(user.id)
      // What changed, said once: v2 now refines her programme, or the halfway review moved it.
      const said = [
        res.plan.refined && !plan.refined && t('Your programme has been refined to cover your goals better.'),
        mid && res.plan.midAdvice === 'derm' && t('Something got worse. Show your skin to a dermatologist before going on: they can find the cause. Skynkod is not a doctor.'),
        mid && res.plan.midAdvice === 'boost' && t('Your programme now gives more room to: {goals}.', { goals: res.plan.boost.map(g => t(goalOf(g).title)).join(', ') }),
        mid && res.plan.midAdvice === 'regular' && t('Actives need regular use to work: try to do your routine as often as you can these next weeks.'),
      ].filter(Boolean)
      if (said.length) Alert.alert(t('Your Rekod'), said.join('\n\n'))
      syncSmartReminders(user.id)
      track('rekod_checkin', { answer: value })
      setPlan(res.plan)
      setRoutine(r => ({ ...r, evening: res.routine.evening }))
      // Every 2 weeks, her progress review follows right away: one moment, not two (integration audit).
      const review = await getCheckInStatus(user.id, { afterRekod: true }).catch(() => null)
      if (review?.due) { setCheckOpen(false); navigation.navigate('SkinCheckIn', { week: review.week }) }
    } catch (error) {
      await logError('Rekod_checkin', error)
      Alert.alert(t('Something went wrong'), t('Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  // Leaves only once it's really saved: offline, she's told and stays in her Rekod.
  const leaveThen = async (after) => {
    try {
      await leaveRekod(user.id)
    } catch (error) {
      await logError('Rekod_leave', error)
      Alert.alert(t('Something went wrong'), t('Your Rekod could not be stopped. Check your connection and try again.'))
      return
    }
    syncSmartReminders(user.id)
    setPlan(null)
    after()
  }
  // Pause and resume (Lita, 2026-12-02).
  const pauseOrResume = async (fn, event) => {
    setBusy(true)
    try {
      const res = await fn(user.id, plan)
      setPlan(res.plan)
      setRoutine(res.routine)
      syncSmartReminders(user.id)
      track(event)
    } catch (error) {
      await logError('Rekod_pause', error)
      Alert.alert(t('Something went wrong'), t('Please try again.'))
    } finally {
      setBusy(false)
    }
  }
  const pause = () => Alert.alert(t('Pause your Rekod?'), t('Holidays, illness, a break: your programme waits for you. Meanwhile your routine keeps the essentials, with no strong active.'), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Pause'), onPress: () => pauseOrResume(pauseRekod, 'rekod_pause') },
  ])
  const resume = () => pauseOrResume(resumeRekod, 'rekod_resume')
  // Leaving offers a pause, and her routine from before Rekod (Lita, 2026-12-02).
  const backToBeforeAndLeave = async () => {
    try {
      await restorePreviousRoutine(user.id, plan)
    } catch (error) {
      await logError('Rekod_leave_previous', error)
      Alert.alert(t('Something went wrong'), t('Your Rekod could not be stopped. Check your connection and try again.'))
      return
    }
    syncSmartReminders(user.id)
    setPlan(null)
    setStep('intro')
  }
  const leave = () => Alert.alert(t('Leave your Rekod?'), t('Your programme, your Day 0 and your progress will be deleted. Need a break? You can pause instead.'), [
    { text: t('Cancel'), style: 'cancel' },
    ...(plan?.pausedAt ? [] : [{ text: t('Pause instead'), onPress: () => pauseOrResume(pauseRekod, 'rekod_pause') }]),
    ...(plan?.previous ? [{ text: t('Back to my routine before Rekod'), style: 'destructive', onPress: backToBeforeAndLeave }] : []),
    { text: plan?.previous ? t('Leave, keep this routine') : t('Leave'), style: 'destructive', onPress: () => leaveThen(() => setStep('intro')) },
  ])

  if (plan === undefined && loadFailed) return (
    <View style={{ flex: 1, backgroundColor: C.solid || C.bg, alignItems: 'center', justifyContent: 'center', gap: SPACING.md, padding: SPACING.xl }}>
      <PageBackdrop />
      <Text style={[GTYPE.bodyStrong, { color: C.text, textAlign: 'center' }]}>{t('Couldn’t load your Rekod')}</Text>
      <Text style={[GTYPE.caption, { color: C.muted, textAlign: 'center' }]}>{t('Check your connection and try again.')}</Text>
      <Pressable onPress={() => { setLoadFailed(false); load() }} hitSlop={10} accessibilityRole="button">
        <Text style={[GTYPE.bodyStrong, { color: C.primary }]}>{t('Try again')}</Text>
      </Pressable>
    </View>
  )
  if (plan === undefined) return <Loading />

  // ---------- The programme is over: did it work, then what next ----------
  if (plan && programmeFinished(plan)) {
    const base = plan.baseline
    const latest = scans[0]
    // The last 3 scans averaged: one odd photo doesn't make a result (Dekod v2).
    const rows = base && latest && latest.id !== base.id ? compareScans(startPoints(scans, plan.startedAt, base.points), averagePoints(scans, 3)) : null
    const weeksDone = planWeeks(plan)
    const advice = endAnswer ? endAdvice(plan, endAnswer, regularity ?? 1) : null
    const run = async (fn, event) => {
      setBusy(true)
      try { await fn(); track(event) } catch (error) {
        await logError('Rekod_end', error)
        Alert.alert(t('Something went wrong'), t('Please try again.'))
      } finally { setBusy(false) }
    }
    const keep = mode => run(async () => {
      const res = await startMaintenance(user.id, plan, profile, mode)
      setPlan(res.plan); setRoutine(res.routine); syncSmartReminders(user.id); setEndAnswer(null)
    }, `rekod_end_${mode}`)
    const extend = () => run(async () => { setPlan(await extendRekod(user.id, plan, 4)); setEndAnswer(null) }, 'rekod_end_extend')
    const backToBefore = () => Alert.alert(t('Back to your routine before Rekod?'), t('It comes back exactly as it was. Without your actives, your results may fade over time.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Go back'), onPress: () => run(async () => { await restorePreviousRoutine(user.id, plan); syncSmartReminders(user.id); setPlan(null); setEndAnswer(null); setStep('intro') }, 'rekod_end_previous') },
    ])
    const newGoal = () => Alert.alert(t('Start a new goal?'), t('Your current routine stays until your new Rekod is ready. Questions you already answered won’t be asked again.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Choose a new goal'), onPress: () => leaveThen(() => { setPicked([]); setEndAnswer(null); setStep('goals') }) },
    ])
    const CHOICES = [
      { id: 'gentle', icon: 'leaf-outline', title: 'Keep my results', text: 'The same products, with fewer strong evenings. Made to last for months.', onPress: () => keep('gentle') },
      { id: 'extend', icon: 'add-circle-outline', title: 'Extend 4 weeks', text: 'The same pace for 4 more weeks, then a new check.', onPress: extend },
      { id: 'asis', icon: 'checkmark-circle-outline', title: 'Keep my routine as it is', text: 'Your skin is happy: same products, same rhythm.', onPress: () => keep('asis') },
      { id: 'simple', icon: 'remove-circle-outline', title: 'A simpler routine', text: 'Cleanser, cream and SPF, with one active two evenings a week.', onPress: () => keep('simple') },
      plan.previous ? { id: 'previous', icon: 'arrow-undo-outline', title: 'Back to my routine before Rekod', text: 'Put back exactly as it was.', onPress: backToBefore } : null,
      { id: 'newgoal', icon: 'flag-outline', title: 'A new goal', text: 'A new programme, built on what your skin already handles.', onPress: newGoal },
    ].filter(Boolean)
    // Our advice, then 2 choices; the others one tap away (Lita, 2026-12-02: lighter screens).
    const NEXT = ['gentle', 'extend', 'newgoal', 'asis', 'simple', 'previous']
    const byNext = [...CHOICES].sort((a, b) => NEXT.indexOf(a.id) - NEXT.indexOf(b.id))
    const ordered = advice ? [...byNext.filter(c => c.id === advice.choice), ...byNext.filter(c => c.id !== advice.choice)] : byNext
    const shown = moreChoices ? ordered : ordered.slice(0, 3)
    return (
      <Shell navigation={navigation} onBack={endAnswer ? () => setEndAnswer(null) : undefined}>
        <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700'), marginTop: SPACING.md }]}>{goalsTitleT(t, plan)} · {t('{n} weeks', { n: weeksDone })}</Text>
        <Text style={[styles.title, { color: C.text }]}>{endAnswer ? t('What would you like now?') : t('Your programme is done 🌸')}</Text>

        {!endAnswer ? (
          <>
            {rows ? (
              <View style={[styles.card, { ...glassCard(C) }]}>
                <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t('Your Dekod, before and after')}</Text>
                {rows.map(r => (
                  <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={[GTYPE.body, { color: C.text, flex: 1 }]}>{t(r.label)}</Text>
                    <Text style={{ color: r.trend === 'better' ? C.success : r.trend === 'worse' ? C.warning : C.muted, fontSize: 13, ...GFW('700') }}>{r.from ? t(LEVEL_LABEL[r.from]) : t('Not read')} → {r.to ? t(LEVEL_LABEL[r.to]) : t('Not read')}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Pressable onPress={() => navigation.navigate('Dekod')} style={[styles.card, { ...glassCard(C), flexDirection: 'row', alignItems: 'center' }]}>
                <FeatureIcon glossy name="scan-circle-outline" size={24} color={C.primary} />
                <Text style={[GTYPE.body, { color: C.text, flex: 1 }]}>{t('Take a Dekod to compare with your Day 0')}</Text>
                <Ionicons name="chevron-forward" size={18} color={C.muted} />
              </Pressable>
            )}
            {regularity !== null ? (
              <Text style={[GTYPE.caption, { color: C.muted, marginTop: SPACING.md }]}>{t('You did your routine on {n}% of the days.', { n: Math.round(regularity * 100) })}</Text>
            ) : null}
            {/* The results quiz (Lita, 2026-12-02): she tells us, goal by goal, what changed */}
            <Text style={[styles.question, { color: C.text, marginTop: SPACING.xl, fontSize: 24, lineHeight: 30 }]}>{t('Your results')}</Text>
            <Text style={[GTYPE.body, { color: C.muted, marginTop: 4 }]}>{t('Since your Day 0, for each goal:')}</Text>
            {goalsOf(plan).map(g => (
              <View key={g} style={[styles.card, { ...glassCard(C) }]}>
                <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t(GOAL_SIGN[g] || goalOf(g).title)}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginTop: SPACING.sm }}>
                  {RESULT_CHOICES.map(([v, label]) => {
                    const on = endResults[g] === v
                    return (
                      <Pressable key={v} onPress={() => { tap(); setEndResults(r => ({ ...r, [g]: v })) }} accessibilityRole="button" accessibilityState={{ selected: on }}
                        style={[styles.chip, { borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : C.card }]}>
                        <Text style={[GTYPE.caption, { color: on ? C.primary : C.text, ...GFW(on ? '700' : '500') }]}>{t(label)}</Text>
                      </Pressable>
                    )
                  })}
                </View>
              </View>
            ))}
            <RButton title="See what comes next" disabled={goalsOf(plan).some(g => !endResults[g])} style={{ marginTop: SPACING.lg }} onPress={() => {
              tap()
              const answer = endAnswerFrom(goalsOf(plan).map(g => endResults[g]))
              setEndAnswer(answer)
              track('rekod_end_answer', { answer })
              // Kept with her programme, for her progress and the next one.
              saveRekodPlan(user.id, { ...plan, endResults }).catch(error => logError('Rekod_endResults', error, {}, 'warn'))
            }} />
          </>
        ) : (
          <>
            <View style={[styles.card, { backgroundColor: C.primarySoft, borderColor: C.primarySoft }]}>
              <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t('Our advice')}</Text>
              <Text style={[GTYPE.body, { color: C.textSecondary, lineHeight: 22 }]}>{t(advice.why)}</Text>
              {advice.choice === 'newgoal' ? (
                <Pressable onPress={() => navigation.navigate('Koda')} hitSlop={8}>
                  <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('Ask Koda about my skin')}</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={{ gap: SPACING.sm, marginTop: SPACING.lg }}>
              {shown.map((c, i) => {
                const best = i === 0
                return (
                  <Pressable key={c.id} disabled={busy} onPress={() => { tap(); c.onPress() }} style={({ pressed }) => [styles.option, {
                    backgroundColor: best ? C.primarySoft : C.card, borderWidth: best ? 2 : 1, borderColor: best ? C.primary : C.border,
                    flexDirection: 'row', alignItems: 'center', gap: SPACING.md, opacity: busy ? 0.6 : pressed ? 0.85 : 1,
                  }]}>
                    <FeatureIcon name={c.icon} size={20} color={C.primary} />
                    <View style={{ flex: 1 }}>
                      {best ? <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('Recommended for you')}</Text> : null}
                      <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t(c.title)}</Text>
                      <Text style={[GTYPE.caption, { color: C.muted, marginTop: 2, lineHeight: 17 }]}>{t(c.text)}</Text>
                    </View>
                  </Pressable>
                )
              })}
            </View>
            {!moreChoices && ordered.length > 3 ? (
              <Pressable onPress={() => { tap(); setMoreChoices(true) }} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: SPACING.md }}>
                <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('See the other choices')} ›</Text>
              </Pressable>
            ) : null}
            <Text style={[GTYPE.caption, { color: C.muted, marginTop: SPACING.lg, lineHeight: 18 }]}>{t('Whatever you choose, a short Rekod review comes back every 4 weeks, and you can change your mind anytime.')}</Text>
          </>
        )}
      </Shell>
    )
  }

  // ---------- Following a programme: an app dashboard ----------
  if (plan) {
    const goal = { ...goalOf(plan.goal), weeks: planWeeks(plan) }
    const week = Math.min(weekOf(plan), goal.weeks)
    // Without Premium the routine is frozen: the week shown is the routine's own (audit 2).
    const pattern = premium === false && routine?.evening ? patternFromRoutine(routine.evening) : weekPattern(plan)
    // The skin day: after midnight it is still last night, as the ticks are (bug hunt 2026-12-01).
    const tonight = pattern[[1, 2, 3, 4, 5, 6, 0].indexOf(skinDay().getDay())]
    const todayIdx = [1, 2, 3, 4, 5, 6, 0].indexOf(skinDay().getDay())
    const due = checkInDue(plan)
    // A 7-day plan may pause the strong nights: say so instead of promising them.
    const pausedNights = new Set([
      ...((sos?.pause || []).includes('retinoid') ? ['retinoid'] : []),
      ...((sos?.pause || []).some(p => p === 'acid' || p === 'exfoliant') ? ['exfoliation'] : []),
    ])
    const tonightPaused = pausedNights.has(tonight)
    return (
      <Shell navigation={navigation} footer={<RButton title="Ask Koda about my Rekod" onPress={() => navigation.navigate('Koda')} />}>
        <View style={styles.dash}>
          {plan.maintenance
            ? <Ring progress={1} label="✓" sub={t('maintenance')} />
            : <Ring progress={week / goal.weeks} label={`${week}`} sub={t('of {n} weeks', { n: goal.weeks })} />}
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[GTYPE.overline, { color: C.primary }]}>{plan.maintenance ? t('My Rekod · keeping my results') : t('My Rekod')}</Text>
            <Text style={[styles.dashTitle, { color: C.text }]} numberOfLines={2}>{goalsTitleT(t, plan)}</Text>
            <View style={[styles.pill, { backgroundColor: C.primarySoft }]}>
              <FeatureIcon name={nightInfo(plan, tonight).icon} size={14} color={C.primary} />
              <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('Tonight')} · {t(nightInfo(plan, tonight).short)}{tonightPaused ? ` · ${t('paused')}` : ''}</Text>
            </View>
          </View>
        </View>

        <View style={styles.weekRow}>
          {pattern.map((night, i) => {
            const strong = night === 'retinoid' || night === 'exfoliation'
            return (
              <View key={i} style={styles.dayCol}>
                <Text style={[GTYPE.caption, { color: i === todayIdx ? C.text : C.muted, fontSize: 11, ...GFW(i === todayIdx ? '700' : '500') }]}>{dayLetters[i]}</Text>
                <View style={[styles.dayDot, { backgroundColor: strong ? C.primary : C.primarySoft, borderWidth: i === todayIdx ? 2 : 0, borderColor: C.text }]}>
                  <FeatureIcon name={NIGHTS[night].icon} size={14} color={strong ? C.onPrimary : C.primary} />
                </View>
              </View>
            )
          })}
        </View>
        {/* One message at a time, the most important first (Lita, 2026-12-02: lighter screens):
            tonight's skin, the SOS plan, a pause, the weekly review, the safety question, the next retinoid step. */}
        {(() => {
          const messages = [
            () => (isReactiveState(skinState?.states) && (tonight === 'retinoid' || tonight === 'exfoliation') ? (
          <View style={[styles.card, { backgroundColor: C.primarySoft, borderColor: C.border, flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' }]}>
            <Ionicons name="time-outline" size={18} color={C.primary} style={{ marginTop: 1 }} />
            <Text style={[GTYPE.caption, { color: C.text, flex: 1, lineHeight: 18 }]}>
              {t('Not right for you tonight: your skin is {state}. Skip the {night} and make it a repair night. Your plan stays the same.', { state: t(stateLabel(skinState.states.find(x => REACTIVE_STATES.includes(x)))).toLowerCase(), night: t(nightInfo(plan, tonight).short).toLowerCase() })}
            </Text>
          </View>
        ) : null),
            () => (pausedNights.size ? (
          <Pressable onPress={() => navigation.navigate('Emergency')} style={[styles.card, { ...glassCard(C), flexDirection: 'row', alignItems: 'center' }]}>
            <FeatureIcon name="medkit-outline" size={22} color={C.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t('Your 7-day plan comes first')}</Text>
              <Text style={[GTYPE.caption, { color: C.muted, marginTop: 2, lineHeight: 18 }]}>
                {(() => {
                  const names = [...pausedNights].map(n => t(n === 'retinoid' ? nightInfo(plan, 'retinoid').short : 'Exfoliation')).join(` ${t('and')} `)
                  return sos?.phase === 'return'
                    ? t('{names} nights are paused for now, and come back step by step, then Rekod picks up where it stopped.', { names })
                    : t('{names} nights are paused for now (until day 7), then Rekod picks up where it stopped.', { names })
                })()}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </Pressable>
        ) : null),
            () => (plan.pausedAt ? (
          // Paused (Lita, 2026-12-02): the programme waits, the routine keeps the essentials.
          <View style={[styles.card, { ...glassCard(C) }]}>
            <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t('Your Rekod is paused')}</Text>
            <Text style={[GTYPE.caption, { color: C.muted, marginTop: 4, lineHeight: 18 }]}>{t('Your routine keeps the essentials: cleanser, cream and sunscreen, no strong active. Your programme picks up where it stopped.')}</Text>
            <RButton small title="Resume my Rekod" onPress={resume} loading={busy} style={{ marginTop: SPACING.md }} />
          </View>
        ) : premium === false ? (
          // Without Premium she keeps her routine as it is today; it no longer adapts.
          <Pressable onPress={() => { tap(); navigation.navigate('Premium') }} style={[styles.card, { backgroundColor: C.card, borderColor: C.primary, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center' }]}>
            <Ionicons name="lock-closed-outline" size={20} color={C.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t('Your routine stays as it is')}</Text>
              <Text style={[GTYPE.caption, { color: C.muted, marginTop: 2, lineHeight: 18 }]}>{t('With Premium, it adapts to your skin every week and the next weeks unlock.')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </Pressable>
        ) : due ? (
          <Pressable onPress={() => { tap(); setCheckOpen(true) }} style={({ pressed }) => [styles.banner, { opacity: pressed ? 0.85 : 1 }]}>
            <Ionicons name="pulse-outline" size={20} color={C.onPrimary} />
            <Text style={[GTYPE.bodyStrong, { color: C.onPrimary, flex: 1 }]}>{plan.maintenance ? t('Your 4-week Rekod review is ready') : t('Your weekly Rekod review is ready')}</Text>
            <Ionicons name="chevron-forward" size={18} color={C.onPrimary} />
          </Pressable>
        ) : null),
            () => (profile && (() => {
          const c = nightCounts(plan)
          const strong = (treatmentOf(plan) === 'retinol' && c.ret > 0) || c.ex > 0
          const man = profile.sex === 'man'
          const unknown = !profile.healthKnown || (!man && (!profile.pregnancy || profile.pregnancy === 'unsaid'))
          if (!strong || !unknown) return null
          return (
            <Pressable onPress={() => navigation.navigate('ProfileChapter', { chapters: ['safety'] })} accessibilityRole="button" style={[styles.card, { ...glassCard(C), flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color={C.primary} />
              <Text style={[GTYPE.caption, { color: C.text, flex: 1, lineHeight: 18 }]}>
                {t(man
                  ? 'Taking a skin treatment (like isotretinoin)? Tell us in your profile: your retinol and acid nights would change, as these actives don’t go with it.'
                  : 'Pregnant, breastfeeding or taking a skin treatment (like isotretinoin)? Tell us in your profile: your retinol and acid nights would change, as these actives aren’t right then.')}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={C.muted} />
            </Pressable>
          )
        })()),
            () => (premium !== false && !plan.pausedAt && stepUpReady(plan) ? (() => {
          const next = retinoidRung(plan) + 1
          const derm = next === RETINOID_RUNGS.length - 1
          return (
            <View style={[styles.card, { ...glassCard(C) }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }}>
                <FeatureIcon name="trending-up-outline" size={18} color={C.primary} />
                <Text style={[GTYPE.bodyStrong, { color: C.text, flex: 1 }]}>{t('Your skin is ready for the next step')}</Text>
              </View>
              <Text style={[GTYPE.caption, { color: C.textSecondary, marginTop: SPACING.sm, lineHeight: 18 }]}>
                {derm
                  ? t('8 good weeks with a stronger retinal. To go further, the next step is tretinoin, on prescription only: ask your dermatologist.')
                  : t('8 good weeks at your full pace. Next: {next}, a little stronger. Finish your bottle first, then tap I’m ready: you’ll start again at 2 nights a week.', { next: t(RETINOID_RUNGS[next]) })}
              </Text>
              <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md }}>
                <RButton small title={derm ? 'Got it' : 'I’m ready'} onPress={() => answerStepUp(true)} style={{ flex: 1 }} />
                {derm ? null : <RButton small outline title="Not now" onPress={() => answerStepUp(false)} style={{ flex: 1 }} />}
              </View>
            </View>
          )
        })() : null),
          ]
          for (const m of messages) { const el = m(); if (el) return el }
          return null
        })()}

        {/* Her routine first: what to do today (Lita, 2026-11-12), her progress below it */}
        <RoutineTabs routine={routine} paused={pausedNights} onOpen={(period, idx) => setSheet({ period, idx })} />

        {/* Dekod × Rekod: progress since Day 0, or the invitation to scan */}
        {(() => {
          const latest = scans[0]
          const base = plan.baseline
          const finished = weekOf(plan) > goal.weeks
          if (base && latest && latest.id !== base.id) {
            const rows = compareScans(startPoints(scans, plan.startedAt, base.points), averagePoints(scans, 3))
            // Folded into one line; a tap shows the details and this week's Dekod (Lita, 2026-12-02).
            const better = rows.filter(r => r.trend === 'better').length
            const worse = rows.filter(r => r.trend === 'worse').length
            const same = rows.length - better - worse
            const summary = [better && t('{n} better', { n: better }), same && t('{n} the same', { n: same }), worse && t('{n} to watch', { n: worse })].filter(Boolean).join(', ')
            const scanDue = (Date.now() - new Date(latest.created_at)) / 86400000 >= 7
            return (
              <View style={[styles.card, { ...glassCard(C) }]}>
                <Pressable onPress={() => { tap(); setProgressOpen(o => !o) }} accessibilityRole="button" accessibilityState={{ expanded: progressOpen }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <FeatureIcon glossy name="scan-circle-outline" size={20} color={C.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[GTYPE.overline, { color: C.primary }]}>{finished ? t('Before / after') : t('Your progress since Day 0')}</Text>
                    {progressOpen ? null : <Text style={[GTYPE.caption, { color: C.text, marginTop: 2 }]}>{summary}{scanDue ? ` · ${t('Dekod due')}` : ''}</Text>}
                  </View>
                  <Ionicons name={progressOpen ? 'chevron-up' : 'chevron-down'} size={16} color={C.muted} />
                </Pressable>
                {progressOpen ? rows.map(r => (
                  <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={[GTYPE.body, { color: C.text, flex: 1 }]}>{t(r.label)}</Text>
                    <Text style={{ color: r.trend === 'better' ? C.success : r.trend === 'worse' ? C.warning : C.muted, fontSize: 13, ...GFW('700') }}>
                      {r.from ? t(LEVEL_LABEL[r.from]) : t('Not read')} → {r.to ? t(LEVEL_LABEL[r.to]) : t('Not read')}
                    </Text>
                  </View>
                )) : null}
                {progressOpen ? (
                  <Pressable onPress={() => { tap(); navigation.navigate('Dekod') }} hitSlop={8} style={{ marginTop: SPACING.sm }}>
                    <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{scanDue ? t('Time for this week’s Dekod') : t('See my Dekod')} ›</Text>
                  </Pressable>
                ) : null}
              </View>
            )
          }
          const lastScanDays = latest ? (Date.now() - new Date(latest.created_at)) / 86400000 : Infinity
          if (lastScanDays < 7) return null
          return (
            <Pressable onPress={() => { tap(); navigation.navigate('Dekod') }} style={({ pressed }) => [styles.card, { ...glassCard(C), flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.85 : 1 }]}>
              <FeatureIcon glossy name="scan-circle-outline" size={26} color={C.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{base ? t('Time for this week’s Dekod') : t('Add your Day 0 with Dekod')}</Text>
                <Text style={[GTYPE.caption, { color: C.muted, marginTop: 2 }]}>{base ? t('See what changed since Day 0.') : t('A first scan, to see your progress week after week.')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.muted} />
            </Pressable>
          )
        })()}

        <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: SPACING.xl, marginTop: SPACING.xl }}>
          <Pressable onPress={() => { tap(); setFullOpen(true) }} hitSlop={10} accessibilityRole="button">
            <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('My programme')}</Text>
          </Pressable>
          {plan.pausedAt ? null : (
            <Pressable onPress={pause} hitSlop={10} accessibilityRole="button">
              <Text style={[GTYPE.caption, { color: C.muted, ...GFW('600') }]}>{t('Pause my Rekod')}</Text>
            </Pressable>
          )}
          <Pressable onPress={leave} hitSlop={10} accessibilityRole="button">
            <Text style={[GTYPE.caption, { color: C.muted, ...GFW('600') }]}>{t('Leave my Rekod')}</Text>
          </Pressable>
        </View>
        <FullPlan visible={fullOpen} onClose={() => setFullOpen(false)} plan={plan} routine={routine} />

        <StepSheet step={sheet && routine?.[sheet.period]?.[sheet.idx]} onClose={() => setSheet(null)} navigation={navigation}
          onFinished={() => { const s2 = sheet; setSheet(null); setTimeout(() => productFinished(s2.period, s2.idx), 400) }}
          retinol={premium !== false && (retinolChoice(plan) || plan.extraRet || plan.extraRetDropped) ? {
            nights: nightCounts(plan).ret, advised: nightCounts({ ...plan, extraRet: 0 }).ret, extra: plan.extraRet || 0,
            canChange: retinolChoice(plan), dropped: plan.extraRetDropped,
            less: () => setRetinolNights(Math.max(0, (plan.extraRet || 0) - 1)), more: moreRetinol,
          } : null}
          onKeep={() => decide(sheet.period, sheet.idx, 'keep')} onRemove={() => decide(sheet.period, sheet.idx, 'remove')}
          onOwn={() => { const s2 = sheet; setSheet(null); setTimeout(() => setOwn({ period: s2.period, index: s2.idx }), 400) }}
          userId={user?.id} onPick={product => { const s2 = sheet; setSheet(null); chooseOption(s2.period, s2.idx, product) }} />
        <BottomSheetModal visible={checkOpen} onClose={() => setCheckOpen(false)}>
          <Text style={[styles.sheetTitle, { color: C.text }]}>{plan.maintenance ? t('Is your skin still doing well?') : t('Any stinging or redness this week?')}</Text>
          <Text style={[GTYPE.caption, { color: C.muted, marginTop: 4 }]}>{t('Your plan adapts to your answer.')}</Text>
          {/* Halfway (Rekod v2, Lita 2026-12-02): one more question in the same sheet, goal by goal */}
          {midReviewDue(plan) ? (
            <View style={{ marginTop: SPACING.lg, gap: SPACING.sm }}>
              <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t('Halfway through: what has changed so far?')}</Text>
              {goalsOf(plan).map(g => (
                <View key={g} style={{ gap: 6 }}>
                  <Text style={[GTYPE.caption, { color: C.textSecondary, ...GFW('700') }]}>{t(GOAL_SIGN[g] || goalOf(g).title)}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {RESULT_CHOICES.map(([v, label]) => {
                      const on = midResults[g] === v
                      return (
                        <Pressable key={v} onPress={() => { tap(); setMidResults(r => ({ ...r, [g]: v })) }} accessibilityRole="button" accessibilityState={{ selected: on }}
                          style={[styles.miniChip, { borderWidth: 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : C.card }]}>
                          <Text style={[GTYPE.caption, { color: on ? C.primary : C.text, ...GFW(on ? '700' : '500') }]}>{t(label)}</Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {(() => {
            // A Dekod from the last 3 days points to an answer.
            const week = recentScan(scans, 3)
            // This week's scans (up to 3) averaged, against Day 0.
            const fromDekod = week && plan.baseline ? checkInFromDekod(startPoints(scans, plan.startedAt, plan.baseline.points), averagePoints(scans.filter(s => Date.now() - new Date(s.created_at).getTime() <= 7 * 86400000), 3)) : null
            // Her journal counts too: 3 days or more with redness or irritation is "a lot", 1–2 "a little".
            const fromJournal = reactDays >= 3 ? 'lot' : reactDays >= 1 ? 'little' : null
            const RANK = { good: 0, little: 1, lot: 2 }
            const suggested = [fromDekod, fromJournal].filter(Boolean).sort((a, b) => RANK[b] - RANK[a])[0] || null
            return (
              <>
                {!week ? (
                  <Pressable onPress={() => { tap(); setCheckOpen(false); navigation.navigate('Dekod') }} style={[styles.option, { backgroundColor: C.primarySoft, marginTop: SPACING.lg, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
                    <FeatureIcon glossy name="scan-circle-outline" size={22} color={C.primary} />
                    <Text style={[GTYPE.bodyStrong, { color: C.primary, flex: 1 }]}>{t('Scan with Dekod first')}</Text>
                    <Ionicons name="chevron-forward" size={16} color={C.primary} />
                  </Pressable>
                ) : null}
                {suggested ? (
                  <Text style={[GTYPE.caption, { color: C.primary, marginTop: SPACING.md }]}>{fromJournal === suggested && fromDekod !== suggested ? t('Your journal this week suggests the highlighted answer.') : t('Your latest Dekod suggests the highlighted answer.')}</Text>
                ) : null}
                <View style={{ gap: SPACING.sm, marginTop: SPACING.lg }}>
                  {[['good', 'All good', purging ? 'Same level while your skin purges' : !canStepUp(plan) ? 'We keep this pace' : skippedWeek ? 'Same pace: more than half of your evenings were skipped this week. No worries, we go on gently.' : 'Next week, a little more'], ['little', 'A little', 'We stay at this level'], ['lot', 'A lot', 'We slow down and let your skin rest']].map(([v, l, h]) => (
                    <Pressable key={v} disabled={busy} onPress={async () => { tap(); await checkIn(v); setCheckOpen(false) }} style={({ pressed }) => [styles.option, { backgroundColor: C.card, borderColor: suggested === v ? C.primary : C.border, borderWidth: suggested === v ? 2 : 1, opacity: pressed ? 0.8 : 1 }]}>
                      {/* The highlight and the line above say where the suggestion comes from: no "· Dekod" glued to the answer (audit 2026-12-02) */}
                      <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t(l)}</Text>
                      <Text style={[GTYPE.caption, { color: C.muted }]}>{t(h)}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )
          })()}
        </BottomSheetModal>
        <OwnProductPicker visible={!!own} userId={user?.id} categories={own ? ownCategories(currentStep(own.period, own.index)) : null} onClose={() => setOwn(null)} onPick={chooseOwn} />
      </Shell>
    )
  }

  // ---------- Joining: one clear screen, Premium said from the start ----------
  if (step === 'intro' && !introHidden) {
    return (
      <Shell navigation={navigation} footer={<RButton title="Start the free quiz" onPress={() => { tap(); setStep('goals') }} />}>
        <View style={[styles.pill, { backgroundColor: C.primarySoft, marginTop: SPACING.md }]}>
          <Ionicons name="diamond" size={11} color={C.plum} />
          <Text style={[GTYPE.caption, { color: C.plum, ...GFW('700') }]}>{/* During the free period, one message only (Lita, 2026-12-02) */}{openPeriod() ? `Premium · ${t('free until Feb 17')}` : premium ? t('Included in your Premium') : t('Premium · free quiz')}</Text>
        </View>
        <Text style={[styles.title, { color: C.text, marginTop: SPACING.md }]}>{t('A skincare plan made for your skin')}</Text>
        <Text style={[GTYPE.body, { color: C.textSecondary, marginTop: SPACING.sm, lineHeight: 22 }]}>{t('Answer a few quick questions and see your plan before you decide.')}</Text>
        <View style={{ gap: SPACING.lg, marginTop: SPACING.xxl }}>
          {[
            ['calendar-outline', '4 to 12 weeks, up to 3 goals'],
            ['flask-outline', 'Your own products first'],
            ['heart-outline', 'Slows down if your skin reacts'],
          ].map(([icon, text]) => (
            <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md }}>
              <View style={[styles.howNum, { backgroundColor: C.primarySoft }]}><FeatureIcon name={icon} size={17} color={C.primary} /></View>
              <Text style={[GTYPE.body, { color: C.text, flex: 1 }]}>{t(text)}</Text>
            </View>
          ))}
        </View>
      </Shell>
    )
  }

  if (step === 'goals' || step === 'intro') {
    // A recent Dekod points to goals: shown as a hint on those options.
    const day0 = recentScan(scans) || scans[0]
    const ideas = day0 ? goalsFromDekod(day0.result?.points) : []
    const toggle = id => setPicked(prev => (prev.includes(id) ? prev.filter(x => x !== id) : prev.length < 3 && !conflictWith(prev, id) ? [...prev, id] : prev))
    return (
      <Shell navigation={navigation} onBack={() => { setIntroHidden(false); setStep('intro') }}
        footer={<RButton title={picked.length ? 'Continue' : 'Pick at least one goal'} disabled={!picked.length} onPress={() => { tap(); confirmGoals() }} />}>
        {quizProgress('goals')}
        <Text style={[styles.question, { color: C.text, marginTop: SPACING.xl }]}>{t('What would you like to work on?')}</Text>
        <Text style={[GTYPE.body, { color: C.textSecondary, marginTop: 4 }]}>{t('Up to 3 goals that work well together. The first one leads your plan.')}</Text>
        <View style={{ gap: SPACING.sm, marginTop: SPACING.xl }}>
          {GOALS.map(g => {
            const pos = picked.indexOf(g.id)
            const on = pos >= 0
            const blocker = on ? null : conflictWith(picked, g.id)
            const full = !on && !blocker && picked.length >= 3
            return (
              <Pressable key={g.id} disabled={!!blocker || full} onPress={() => { tap(); toggle(g.id) }} style={({ pressed }) => [styles.option, {
                backgroundColor: on ? C.primarySoft : C.card, borderColor: on ? C.primary : C.border, borderWidth: on ? 2 : 1,
                flexDirection: 'row', alignItems: 'center', gap: SPACING.md, opacity: blocker || full ? 0.45 : 1, transform: [{ scale: pressed ? 0.98 : 1 }],
              }]}>
                <FeatureIcon name={GOAL_ICONS[g.id] || 'rekod'} size={20} color={C.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t(g.title)}</Text>
                  <Text style={[GTYPE.caption, { color: C.muted }]}>
                    {blocker ? t('Not with {goal}: {why}', { goal: t(goalOf(blocker).title), why: blocker === 'calm' || g.id === 'calm' ? t('a reactive skin first repairs its barrier, without exfoliation') : t('they work against each other') }) : t(g.subtitle)}
                  </Text>
                </View>
                {ideas.includes(g.id) && !on ? <Text style={[styles.miniChip, { color: C.primary, backgroundColor: C.primarySoft }]}>{t('From your Dekod')}</Text> : null}
                {on ? <View style={styles.pickNum}><Text style={{ color: C.onPrimary, fontSize: 12, ...GFW('800') }}>{pos + 1}</Text></View> : null}
              </Pressable>
            )
          })}
        </View>
      </Shell>
    )
  }

  if (step === 'preview' && preview) {
    const weeks = draft ? projectRekod(draft) : []
    const total = draft ? planWeeks(draft) : goalOf(answers.goal).weeks
    const longest = (answers.goals?.length ? answers.goals : [answers.goal]).reduce((a, g) => (goalOf(g).weeks > goalOf(a).weeks ? g : a), answers.goal)
    const first = weeks[0]
    const kept = [...(preview.morning || []), ...(preview.evening || [])].filter(x => x.owned).length
    const locked = premium === false
    const nightsIn = first ? ['exfoliation', 'retinoid', 'repair', 'reset'].filter(n => first.pattern.includes(n)) : []
    const activesFrom = weeks.find(w => w.week > 1 && (w.counts.ret > first?.counts.ret || w.counts.ex > first?.counts.ex))?.week
    return (
      <Shell
        navigation={navigation}
        onBack={() => setStep('products')}
        footer={(
          <>
            {locked
              ? <RButton title="Start · 7 days free" onPress={() => { tap(); navigation.navigate('Premium') }} />
              : <RButton title="Start my Rekod" onPress={() => { tap(); adopt() }} loading={busy} />}
            {locked ? <Text style={[GTYPE.caption, { color: C.muted, textAlign: 'center', marginTop: SPACING.sm }]}>{t('Cancel anytime')}</Text> : null}
          </>
        )}
      >
        <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700'), marginTop: SPACING.md }]}>{t('Your plan')} · {goalsTitleT(t, answers)}</Text>
        <Text style={[styles.title, { color: C.text }]}>{t('{n} weeks', { n: total })}</Text>
        <Text style={[GTYPE.body, { color: C.textSecondary, marginTop: SPACING.xs, lineHeight: 22 }]}>{t(draft ? planWhy(draft) : goalOf(answers.goal).why)}</Text>
        {/* Her health comes first (rulebook section 6): one honest line on what Rekod holds back. */}
        {precautionOf(draft) ? (
          <View style={[styles.tileRow, { ...glassCard(C), marginTop: SPACING.md, flexDirection: 'row', gap: SPACING.sm }]}>
            <FeatureIcon name="medkit-outline" size={17} color={C.primary} style={{ marginTop: 2 }} />
            <Text style={[GTYPE.caption, { color: C.text, flex: 1, lineHeight: 18 }]}>{t(precautionOf(draft))}</Text>
          </View>
        ) : null}

        <LabSection style={[styles.section, { color: C.muted }]}>{t("WHAT YOU'LL DO")}</LabSection>
        <View style={[styles.tileRow, { ...glassCard(C) }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }}>
            <FeatureIcon name="sunny-outline" size={17} color={C.primary} />
            <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t('Every morning, the same steps')}</Text>
          </View>
          <Text style={[GTYPE.caption, { color: C.textSecondary, marginTop: 6 }]}>{(preview.morning || []).map(x => t(MORNING_WORDS[x.key] || x.action)).join(' → ')}</Text>
        </View>
        {first ? (
          <View style={[styles.tileRow, { ...glassCard(C), marginTop: SPACING.sm }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }}>
              <FeatureIcon name="moon-outline" size={17} color={C.primary} />
              <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t('In the evening, it changes through the week')}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACING.md }}>
              {first.pattern.map((night, i) => {
                const strong = night === 'retinoid' || night === 'exfoliation'
                return (
                  <View key={i} style={styles.dayCol}>
                    <Text style={{ color: C.muted, fontSize: 11 }}>{dayLetters[i]}</Text>
                    <View style={[styles.dayDot, { width: 32, height: 32, backgroundColor: strong ? C.primary : C.primarySoft }]}>
                      <FeatureIcon name={NIGHTS[night].icon} size={14} color={strong ? C.onPrimary : C.primary} />
                    </View>
                  </View>
                )
              })}
            </View>
            <View style={{ gap: 6, marginTop: SPACING.md }}>
              {nightsIn.map(n => (
                <View key={n} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                  <FeatureIcon name={NIGHTS[n].icon} size={14} color={C.primary} style={{ marginTop: 2 }} />
                  <Text style={[GTYPE.caption, { color: C.textSecondary, flex: 1, lineHeight: 18 }]}>
                    <Text style={{ color: C.text, ...GFW('700') }}>{t(n === 'retinoid' ? TREATMENT_LABEL[first.treatment] : NIGHTS[n].label)}</Text>{t(':')} {t(NIGHT_WORDS[n === 'retinoid' ? first.treatment : n])}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* The programme, step by step: no promised result (Lita, 2026-12-02) */}
        <LabSection style={[styles.section, { color: C.muted }]}>{t('YOUR PROGRAMME')}</LabSection>
        {[
          [t('Weeks 1 and 2'), t('Your skin gets used to the routine. Gentle, no rush.')],
          activesFrom && activesFrom < total ? [t('From week {n}', { n: activesFrom }), t('Your actives increase step by step, only if your skin is fine.')] : null,
          [t('Every week'), t('Your Rekod review: tell us how your skin feels, and your programme adapts.')],
          [t('Week {n}', { n: total }), t('Your results quiz: you tell us what changed for each goal, and we choose what comes next together.')],
        ].filter(Boolean).map(([when, what], i, arr) => (
          <View key={when} style={{ flexDirection: 'row', gap: SPACING.md }}>
            <View style={{ alignItems: 'center' }}>
              <View style={[styles.timeDot, { backgroundColor: i === arr.length - 1 ? C.primary : C.primarySoft, borderColor: C.primary }]} />
              {i < arr.length - 1 ? <View style={[styles.timeLine, { backgroundColor: C.border }]} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: SPACING.md }}>
              <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{when}</Text>
              <Text style={[GTYPE.caption, { color: C.textSecondary, marginTop: 2, lineHeight: 18 }]}>{what}</Text>
            </View>
          </View>
        ))}
        {/* Honest limits, and the treatments worth asking about, for each goal (Lita, 2026-10-24) */}
        <Pressable onPress={() => navigation.navigate('Condition', { id: GOAL_CONDITION[longest] || 'fine-lines' })} hitSlop={6} style={{ marginBottom: SPACING.md }}>
          <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('What skincare can and can’t do, and the treatments to ask about ›')}</Text>
        </Pressable>

        <LabSection style={[styles.section, { color: C.muted }]}>{t('YOUR PRODUCTS')}</LabSection>
        <View style={[styles.tileRow, { ...glassCard(C) }]}>
          <Text style={[GTYPE.body, { color: C.text }]}>{kept ? (kept > 1 ? t('{n} of your own products are kept.', { n: kept }) : t('{n} of your own product is kept.', { n: kept })) : answers.productPref === 'new' ? t('We suggest a product for each step.') : t('None of your products fits these steps yet: we suggest one for each.')}</Text>
          <Text style={[GTYPE.caption, { color: C.muted, marginTop: 2 }]}>{t('Every product is checked against your skin. No brand pays to be suggested.')}</Text>
        </View>
        {locked ? (
          <Pressable onPress={() => { tap(); navigation.navigate('Premium') }} style={[styles.tileRow, { borderColor: C.primary, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.sm }]}>
            <Ionicons name="lock-closed-outline" size={17} color={C.primary} />
            <Text style={[GTYPE.body, { color: C.primary, flex: 1 }]}>{t('Each step with its product, and your plan week by week')}</Text>
          </Pressable>
        ) : (
          <>
            <Pressable onPress={() => { tap(); setFullOpen(true) }} hitSlop={8} style={{ marginTop: SPACING.lg, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="calendar-outline" size={15} color={C.primary} />
              <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('See how your weeks go')}</Text>
            </Pressable>
            <RoutineTabs routine={preview} onOpen={(period, idx) => setSheet({ period, idx })} />
          </>
        )}
        {draft ? <FullPlan visible={fullOpen} onClose={() => setFullOpen(false)} plan={draft} routine={preview} /> : null}
        <StepSheet step={sheet && preview?.[sheet.period]?.[sheet.idx]} onClose={() => setSheet(null)} navigation={navigation}
          onKeep={() => decide(sheet.period, sheet.idx, 'keep')} onRemove={() => decide(sheet.period, sheet.idx, 'remove')}
          onOwn={() => { const s2 = sheet; setSheet(null); setTimeout(() => setOwn({ period: s2.period, index: s2.idx }), 400) }}
          userId={user?.id} onPick={product => { const s2 = sheet; setSheet(null); chooseOption(s2.period, s2.idx, product) }} />
        <OwnProductPicker visible={!!own} userId={user?.id} categories={own ? ownCategories(currentStep(own.period, own.index)) : null} onClose={() => setOwn(null)} onPick={chooseOwn} />
      </Shell>
    )
  }

  // Quiz: one question per screen.
  const QUESTIONS = {
    sensitive: { n: 1, title: 'Does your skin react easily?', options: [{ v: false, t: 'Rarely' }, { v: true, t: 'Yes, often' }] },
    expRet: { title: 'Is your skin used to retinol?', sub: 'Retinol, retinal or a prescription retinoid.', key: 'retExp', options: [{ v: 'none', t: 'Never tried it' }, { v: 'some', t: 'A little' }, { v: 'used', t: 'Yes, regularly' }] },
    expAcid: { title: 'Is your skin used to exfoliating acids?', sub: 'AHA, BHA, glycolic or salicylic acid, peels.', key: 'acidExp', options: [{ v: 'none', t: 'Never tried them' }, { v: 'some', t: 'A little' }, { v: 'used', t: 'Yes, regularly' }] },
    products: { title: 'Which products should your plan use?', sub: 'Every product we suggest is checked against your skin.', key: 'productPref', options: [{ v: 'own', t: 'Mine first, when they suit my skin' }, { v: 'new', t: 'Suggest new products' }] },
  }
  const q = QUESTIONS[step]
  if (!q || busy) return <Loading label={busy ? 'Building your Rekod…' : undefined} />
  return (
    <Shell navigation={navigation} scroll={false} onBack={() => setStep(quizOrder[quizOrder.indexOf(step) - 1] || 'goals')}>
      {quizProgress(step)}
      <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700'), marginTop: SPACING.xl }]}>{t(goalOf(answers.goal).title)}</Text>
      <Text style={[styles.question, { color: C.text }]}>{t(q.title)}</Text>
      {q.sub ? <Text style={[GTYPE.body, { color: C.textSecondary }]}>{t(q.sub)}</Text> : null}
      <View style={{ gap: SPACING.md, marginTop: SPACING.xl }}>
        {q.options.map(o => {
          // Only what she tapped in this quiz looks chosen: "Rarely" isn't pre-selected (audit 2026-12-02).
          const selected = picks[q.key || step] && answers[q.key || step] === o.v
          return (
            <Pressable key={String(o.v)} onPress={() => { tap(); answer(q.key || step, o.v) }} style={({ pressed }) => [styles.option, {
              backgroundColor: selected ? C.primarySoft : C.card,
              borderColor: selected ? C.primary : C.border,
              borderWidth: selected ? 2 : 1,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            }]}>
              <Text style={[GTYPE.bodyStrong, { color: C.text, fontSize: 16 }]}>{t(o.t)}</Text>
            </Pressable>
          )
        })}
      </View>
    </Shell>
  )
}

// ---------- Pieces ----------

const tap = () => { Haptics.selectionAsync().catch(() => {}) }
// The higher of her two experiences sets her starting level (Rekod v2).
const EXP_RANK = { none: 0, some: 1, used: 2 }
const maxExp = (a, b) => ([a, b].filter(Boolean).sort((x, y) => EXP_RANK[y] - EXP_RANK[x])[0] || 'none')

const MORNING_WORDS = { cleanser: 'Cleanser', thermal: 'Thermal water', serum: 'Serum', moisturizer: 'Moisturizer', sunscreen: 'SPF 50' }
const NIGHT_WORDS = {
  exfoliation: 'an acid gently clears pores and dead cells.',
  retinol: 'retinol renews your skin; it starts low and increases slowly.',
  azelaic: 'azelaic acid calms redness and evens the tone, gently.',
  // Young skin without a retinol goal (pregnancy now gets azelaic acid, 2026-10-27).
  gentle: 'a gentle treatment (bakuchiol or peptides) works softly on your goal.',
  repair: 'soothing care, your skin rests and rebuilds.',
  reset: 'just cleanser and cream: a night off.',
}
// What Rekod holds back for her health, in one line (rulebook section 6).
const precautionOf = plan => (!plan ? null
  : plan.fragile ? 'Your treatment is your main active: Rekod adds no other strong active on top, only gentle care around it.'
  : plan.cystic ? 'Deep, painful spots heal best with a dermatologist: they can prescribe what skincare can’t. Meanwhile, your Rekod stays gentle, with no new strong active.'
  : plan.perioral ? 'With perioral dermatitis, doctors advise as few products as possible: your Rekod keeps only a cleanser, a light cream and SPF.'
  : (plan.rosacea || plan.eczema) && !plan.retinolOk ? 'With rosacea or eczema, Rekod uses no retinol unless your dermatologist agrees. You can tell us in My Skyn Profile.'
  : null)
// The treatment night's true name (Rekod audit 2026-10-25).
const TREATMENT_LABEL = { retinol: 'Retinol night', azelaic: 'Azelaic acid night', gentle: 'Gentle treatment night' }
// The end quiz (Lita, 2026-12-02): what each goal is about, and her answers.
const GOAL_SIGN = { clear: 'Your breakouts', antiaging: 'Your fine lines', spots: 'Your dark spots', glow: 'Your skin’s radiance', pores: 'Your pores and shine', calm: 'Your redness and reactions', hydration: 'Your dryness and tightness' }
const RESULT_CHOICES = [['better', 'Better'], ['little', 'A little better'], ['same', 'The same'], ['worse', 'Worse']]
// Something worse: see a dermatologist; all better: "yes"; something better: "a little"; nothing: "not really".
const endAnswerFrom = list => (list.includes('worse') ? 'worse' : list.every(v => v === 'better') ? 'yes' : list.some(v => v === 'better' || v === 'little') ? 'little' : 'no')
const GOAL_ICONS = { clear: 'water-outline', antiaging: 'hourglass-outline', spots: 'contrast-outline', glow: 'sunny-outline', pores: 'grid-outline', calm: 'leaf-outline', hydration: 'rainy-outline' }
const STEP_ICONS = { cleanser: 'water-outline', serum: 'eyedrop-outline', moisturizer: 'leaf-outline', sunscreen: 'sunny-outline', exfoliant: 'refresh-outline', treatment: 'moon-outline', eye: 'eye-outline', lips: 'happy-outline', lipscrub: 'refresh-outline', lipmask: 'moon-outline' }

function Ring({ progress, label, sub }) {
  const size = 104, stroke = 9, r = (size - stroke) / 2, c = 2 * Math.PI * r
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.primarySoft} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.primary} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - Math.max(0.03, Math.min(1, progress)))} />
      </Svg>
      <Text style={{ color: C.text, fontSize: 30, ...GFW('700') }}>{label}</Text>
      <Text style={{ color: C.muted, fontSize: 11 }}>{sub}</Text>
    </View>
  )
}

// Morning / Evening tabs; each step is a compact row, details open in a sheet.
function RoutineTabs({ routine, onOpen, paused }) {
  const t = useT()
  const periodNow = () => (new Date().getHours() >= 16 ? 'evening' : 'morning')
  const [tab, setTab] = useState(periodNow)
  // Opened in the morning and come back to in the evening: the tab follows the time (audit 2026-12-02).
  useFocusEffect(useCallback(() => { setTab(periodNow()) }, []))
  const steps = routine?.[tab] || []
  return (
    <View style={{ marginTop: SPACING.xl }}>
      <View style={[styles.segment, { backgroundColor: C.card }]}>
        {[['morning', 'Morning', 'sunny-outline'], ['evening', 'Evening', 'moon-outline']].map(([id, label, icon]) => (
          <Pressable key={id} onPress={() => { tap(); setTab(id) }} style={[styles.segmentItem, tab === id && { backgroundColor: C.primary }]}>
            <FeatureIcon name={icon} size={15} color={tab === id ? C.onPrimary : C.muted} />
            <Text style={[GTYPE.bodyStrong, { color: tab === id ? C.onPrimary : C.muted, fontSize: 14 }]}>{t(label)}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ gap: SPACING.sm, marginTop: SPACING.md }}>
        {steps.map((s, idx) => (
          <Pressable key={`${s.key}-${idx}`} onPress={() => { tap(); onOpen(tab, idx) }} style={({ pressed }) => [styles.row, { ...glassCard(C), opacity: pressed ? 0.8 : paused?.has(s.night) ? 0.5 : 1 }]}>
            <View style={[styles.rowIcon, { ...glassBubble(C), backgroundColor: C.primarySoft }]}>
              <FeatureIcon name={s.night === 'repair' ? 'bandage-outline' : STEP_ICONS[s.key] || 'ellipse-outline'} size={18} color={C.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[GTYPE.caption, { color: C.muted, ...GFW('700'), fontSize: 11, letterSpacing: 0.6 }]}>{idx + 1} · {t(s.action).toUpperCase()}</Text>
              <Text style={[styles.product, { color: C.text }]} numberOfLines={1}>{s.doctor ? t(s.product) : s.product || t('Pick a product')}</Text>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {s.keys?.[0] ? <Text style={[styles.miniChip, { color: C.primary, backgroundColor: C.primarySoft }]}>{t(s.keys[0].name)}</Text> : null}
                {s.days?.length ? <Text style={[styles.miniChip, { color: C.muted, backgroundColor: C.card }]}>{describeDays(s.days).split(', ').map(d => t(d)).join(', ')}</Text> : null}
                {/* A medicine (Rekod v2): Skynkod never prescribes, she asks her doctor */}
                {s.doctor ? <Text style={[styles.miniChip, { color: C.warning, backgroundColor: C.warningSoft }]}>{t('Ask your doctor')}</Text>
                  : s.product ? <Text style={[styles.miniChip, { color: s.owned ? C.success : C.primary, backgroundColor: s.owned ? C.successSoft : C.primarySoft }]}>{s.owned ? t('✓ Yours') : t('Suggested')}</Text> : null}
                {PROVEN.includes(s.action) ? <Text style={[styles.miniChip, { color: C.success, backgroundColor: C.successSoft }]}>{t('Proven')}</Text> : null}
                {paused?.has(s.night) ? <Text style={[styles.miniChip, { color: C.warning, backgroundColor: C.warningSoft }]}>{t('Paused · 7-day plan')}</Text> : null}
              </View>
            </View>
            {s.issues?.length || !s.product ? <View style={[styles.warnDot, { backgroundColor: s.issues?.[0]?.level === 'avoid' ? '#CF4F57' : '#C98422' }]} /> : null}
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </Pressable>
        ))}
      </View>
    </View>
  )
}

// The whole programme, week by week: what each morning and evening looks
// like, and what comes in when. A forecast: check-ins can slow it down.
const NIGHT_PRODUCT_HINT = { exfoliation: 'A gentle exfoliant, picked for your skin when it starts', retinoid: 'Your treatment, picked for your skin when it starts', repair: 'A repair serum', reset: 'Just cleanse and moisturize' }
function FullPlan({ visible, onClose, plan, routine }) {
  const t = useT()
  const dayLetters = t('M T W T F S S').split(' ')
  const [open, setOpen] = useState(null)
  if (!plan) return null
  const weeks = projectRekod(plan)
  const now = weeks.find(w => w.now)?.week || 1
  const morning = (routine?.morning || []).map(s => s.product || s.action)
  const productFor = night => (routine?.evening || []).find(s => s.night === night)?.product
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: C.solid || C.bg }}>
<PageBackdrop />
        <View style={[styles.topBar, { paddingTop: SPACING.lg }]}>
          <View style={{ width: 26 }} />
          <Text style={[GTYPE.overline, { color: C.primary }]}>{t('Your {n}-week plan', { n: weeks.length })}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={t('Close')}><Ionicons name="close" size={24} color={C.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={[styles.title, { color: C.text }]}>{goalsTitleT(t, plan)}</Text>
          <Text style={[GTYPE.caption, { color: C.muted, marginTop: 4, lineHeight: 18 }]}>
            {t('Each week is revealed as you go, adjusted to your weekly Rekod review: if your skin reacts, your plan slows down.')}
          </Text>

          <View style={[styles.card, { ...glassCard(C) }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <FeatureIcon name="sunny-outline" size={18} color={C.primary} />
              <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t('Every morning, all {n} weeks', { n: weeks.length })}</Text>
            </View>
            {morning.map((m, i) => <Text key={i} style={[GTYPE.caption, { color: C.textSecondary }]}>{i + 1}. {t(m)}</Text>)}
          </View>

          <View style={{ gap: SPACING.sm, marginTop: SPACING.lg }}>
            {weeks.map(w => {
              // The programme reveals itself as she goes: this week and the next.
              if (w.week > now + 1) {
                return (
                  <View key={w.week} style={[styles.option, { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }]}>
                    <Text style={[GTYPE.bodyStrong, { color: C.muted, width: 70 }]}>{t('Week {n}', { n: w.week })}</Text>
                    <Text style={[GTYPE.caption, { color: C.muted, flex: 1 }]}>{t('Revealed in week {n}, adjusted to your skin', { n: w.week - 1 })}</Text>
                    <Ionicons name="lock-closed-outline" size={15} color={C.muted} />
                  </View>
                )
              }
              const isOpen = open === w.week || (open === null && w.week === now)
              return (
                <Pressable key={w.week} onPress={() => { tap(); setOpen(isOpen ? -1 : w.week) }}
                  style={[styles.option, { backgroundColor: w.now ? C.primarySoft : C.card, borderWidth: 1, borderColor: w.now ? C.primary : C.border, opacity: w.past ? 0.6 : 1 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }}>
                    <Text style={[GTYPE.bodyStrong, { color: C.text, width: 70 }]}>{t('Week {n}', { n: w.week })}</Text>
                    <Text style={[GTYPE.caption, { color: C.muted, flex: 1 }]}>{t(w.phase)}</Text>
                    {w.now ? <Text style={{ color: C.primary, fontSize: 11, ...GFW('800'), letterSpacing: 0.6 }}>{t('NOW')}</Text> : null}
                    <FeatureIcon name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color={C.muted} />
                  </View>
                  {w.changes.length ? <Text style={[GTYPE.caption, { color: C.primary, marginTop: 4 }]}>{w.changes.map(x => tChange(t, x)).join(' · ')}</Text> : null}
                  {isOpen ? (
                    <View style={{ marginTop: SPACING.md, gap: SPACING.sm }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        {w.pattern.map((night, i) => {
                          const strong = night === 'retinoid' || night === 'exfoliation'
                          return (
                            <View key={i} style={styles.dayCol}>
                              <Text style={{ color: C.muted, fontSize: 11 }}>{dayLetters[i]}</Text>
                              <View style={[styles.dayDot, { width: 30, height: 30, backgroundColor: strong ? C.primary : C.primarySoft }]}>
                                <FeatureIcon name={NIGHTS[night].icon} size={13} color={strong ? C.onPrimary : C.primary} />
                              </View>
                            </View>
                          )
                        })}
                      </View>
                      {['retinoid', 'exfoliation', 'repair', 'reset'].filter(n => w.pattern.includes(n)).map(n => (
                        <View key={n} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                          <FeatureIcon name={NIGHTS[n].icon} size={15} color={C.primary} style={{ marginTop: 2 }} />
                          <View style={{ flex: 1 }}>
                            <Text style={[GTYPE.caption, { color: C.text, ...GFW('700') }]}>
                              {t(n === 'retinoid' ? TREATMENT_LABEL[w.treatment] : NIGHTS[n].label)} · {w.pattern.filter(x => x === n).length}×
                            </Text>
                            <Text style={[GTYPE.caption, { color: C.textSecondary }]}>{productFor(n) || t(NIGHT_PRODUCT_HINT[n])}</Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </Pressable>
              )
            })}
          </View>
        </ScrollView>
      </View>
    </Modal>
  )
}

function BottomSheetModal({ visible, onClose, children }) {
  const t = useT()
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('Close')} />
      <View style={styles.bottomSheet}>
        <View style={styles.handle} />
        {children}
      </View>
    </Modal>
  )
}

// A step's details: why, key ingredients, safety, the product page.
function StepSheet({ step: s, onClose, navigation, onOwn, onKeep, onRemove, onPick, onFinished, retinol, userId }) {
  const t = useT()
  // "Change product" is folded: one line until she opens it (Lita, 2026-12-02: lighter screens).
  const [changeOpen, setChangeOpen] = useState(false)
  React.useEffect(() => { setChangeOpen(false) }, [s?.product_id, s?.key, s?.night])
  // Other 100% safe products for this step, to choose from.
  const [options, setOptions] = useState(null)
  const [findOpen, setFindOpen] = useState(false)
  React.useEffect(() => {
    setOptions(null)
    if (!s?.product_id || !userId || !onPick) return
    let active = true
    optionsForStep(userId, s, 2).then(list => { if (active) setOptions(list) }).catch(() => { if (active) setOptions([]) })
    return () => { active = false }
  }, [s?.product_id, s?.key, s?.night, userId])
  return (
    <BottomSheetModal visible={!!s} onClose={onClose}>
      {s ? (
        <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ gap: SPACING.md }}>
          <Text style={[GTYPE.overline, { color: C.primary }]}>{t(s.action)}{s.days?.length ? ` · ${describeDays(s.days).split(', ').map(d => t(d)).join(', ')}` : ''}</Text>
          {s.doctor ? (
            <Text style={[styles.miniChip, { alignSelf: 'flex-start', color: C.warning, backgroundColor: C.warningSoft }]}>{t('A medicine: only a doctor can prescribe it')}</Text>
          ) : s.product ? (
            <Text style={[styles.miniChip, { alignSelf: 'flex-start', color: s.owned ? C.success : C.primary, backgroundColor: s.owned ? C.successSoft : C.primarySoft }]}>
              {s.owned ? t('✓ Your product') : t('Suggested for your skin')}
            </Text>
          ) : null}
          <Text style={[styles.sheetTitle, { color: C.text }]}>{s.doctor ? t(s.product) : s.product || t('No product yet')}</Text>
          {s.why ? <Text style={[GTYPE.body, { color: C.textSecondary, lineHeight: 22 }]}>{tSentences(t, s.why)}</Text> : null}
          {s.tip ? <Text style={[GTYPE.caption, { color: C.textSecondary, lineHeight: 18, marginTop: SPACING.xs }]}>{tSentences(t, s.tip)}</Text> : null}
          {/* The retinol guide, where she needs it (Lita, 2026-11-10) */}
          {s.night === 'retinoid' && /^Retin[oa]l$/.test(s.action) ? (
            <Pressable onPress={() => { onClose(); navigation.navigate('Article', { id: 'retinol-start' }) }} hitSlop={8} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="book-outline" size={15} color={C.primary} />
              <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('How to start')}</Text>
            </Pressable>
          ) : null}
          {/* Her retinol nights, on the retinol step itself (Lita, 2026-12-02: lighter Rekod page) */}
          {retinol && s.night === 'retinoid' ? (
            <View style={[styles.tileRow, { ...glassCard(C) }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }}>
                <FeatureIcon name="moon-outline" size={18} color={C.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{t('Retinol nights')}</Text>
                  <Text style={[GTYPE.caption, { color: C.muted }]}>{t('{n} a week', { n: retinol.nights })}{retinol.nights === retinol.advised ? ` · ${t('the pace we advise')}` : ` · ${t('we advise {n}', { n: retinol.advised })}`}</Text>
                </View>
                {retinol.canChange ? (
                  <>
                    <Pressable onPress={retinol.less} disabled={!retinol.extra} hitSlop={8} accessibilityLabel={t('One retinol night less')}
                      style={[styles.stepBtn, { borderColor: C.border, opacity: retinol.extra ? 1 : 0.35 }]}>
                      <Ionicons name="remove" size={16} color={C.primary} />
                    </Pressable>
                    <Pressable onPress={retinol.more} disabled={retinol.nights >= 7} hitSlop={8} accessibilityLabel={t('One retinol night more')}
                      style={[styles.stepBtn, { borderColor: C.border, opacity: retinol.nights >= 7 ? 0.35 : 1 }]}>
                      <Ionicons name="add" size={16} color={C.primary} />
                    </Pressable>
                  </>
                ) : null}
              </View>
              {retinol.dropped ? (
                <Text style={[GTYPE.caption, { color: C.textSecondary, marginTop: SPACING.sm, lineHeight: 18 }]}>{t('Your skin reacted: we went back to the pace we advise. You can add nights again once it’s calm.')}</Text>
              ) : null}
            </View>
          ) : null}
          {s.issues?.length ? (
            <View style={[styles.issueBox, { borderColor: s.issues[0].level === 'avoid' ? '#CF4F57' : '#C98422' }]}>
              <Text style={[GTYPE.caption, { color: s.issues[0].level === 'avoid' ? '#CF4F57' : '#C98422', ...GFW('700') }]}>
                {s.issues[0].level === 'avoid' ? t('Not recommended for your skin') : t('Not 100% safe for your skin')}
              </Text>
              {s.issues.map((i, n) => <Text key={n} style={[GTYPE.caption, { color: C.textSecondary, lineHeight: 18 }]}>• {t(i.text)}{i.detail ? `. ${t(i.detail)}` : ''}</Text>)}
            </View>
          ) : null}
          {s.issues?.length && s.product ? (
            <View style={[styles.bestBox, { backgroundColor: C.card }]}>
              <Text style={[GTYPE.bodyStrong, { color: C.text }]}>{s.accepted ? t('You chose to keep it') : t('The best option we found')}</Text>
              <Text style={[GTYPE.caption, { color: C.textSecondary, lineHeight: 18 }]}>
                {t('No product for this step is 100% safe for your skin yet (because of the points above), so this is the closest match.')}
              </Text>
              <Text style={[GTYPE.caption, { color: C.primary, lineHeight: 18, ...GFW('600') }]}>
                {t('Test it first: a little on a small area of your jawline, morning and evening, for 3 to 5 days. Redness, itching, swelling or spots? Stop and remove it. Then use it on your whole face every other evening for the first week.')}
              </Text>
              {!s.accepted ? (
                <View style={{ gap: SPACING.sm, marginTop: SPACING.sm }}>
                  <RButton small title="Keep it and patch test" onPress={onKeep} />
                  <RButton small outline title="Remove from my routine" onPress={onRemove} />
                </View>
              ) : (
                <Pressable onPress={onRemove} hitSlop={8} style={{ marginTop: 4 }}>
                  <Text style={[GTYPE.caption, { color: C.muted, ...GFW('700') }]}>{t('Remove from my routine')}</Text>
                </Pressable>
              )}
            </View>
          ) : null}
          {s.keys?.length ? (
            <View style={styles.keys}>
              {s.keys.map(k => (
                <Pressable key={k.id} onPress={() => { onClose(); navigation.navigate('Ingredient', { id: k.id }) }} style={[styles.keyChip, { backgroundColor: C.primarySoft }]}>
                  <Text style={[GTYPE.caption, { color: C.primary, ...GFW('600') }]}>{t(k.name)}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {s.product_id ? <RButton title="See the product" onPress={() => { onClose(); navigation.navigate('Product', { id: s.product_id }) }} /> : null}
          {s.doctor ? null : changeOpen ? (
            <>
          {/* Her own product: options with the same active, or why there are none (Lita, 2026-12-01) */}
          {options?.[0]?.none ? (
            <View style={[styles.tileRow, { ...glassCard(C), gap: 4 }]}>
              <Text style={[GTYPE.caption, { color: C.muted, ...GFW('700'), letterSpacing: 0.6 }]}>{t('OTHER OPTIONS WITH THE SAME ACTIVE')}</Text>
              <Text style={[GTYPE.caption, { color: C.textSecondary, lineHeight: 18 }]}>{options[0].kind === 'sunscreen' ? t('No other sunscreen with the same protection and the same kind of filters in our catalogue yet. We add more every week.') : t('No other product with {active} at this dose in our catalogue yet. We add more every week.', { active: t(options[0].active) })}</Text>
              {/* Koda searches the web for one (Lita, 2026-12-01) */}
              <Pressable onPress={() => setFindOpen(true)} hitSlop={8} accessibilityRole="button" style={{ marginTop: 4 }}>
                <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('Ask Koda to search the web')} ›</Text>
              </Pressable>
              <KodaFindSheet visible={findOpen} productId={s.product_id} onClose={() => setFindOpen(false)} />
            </View>
          ) : options?.length ? (
            <View style={{ gap: SPACING.sm }}>
              <Text style={[GTYPE.caption, { color: C.muted, ...GFW('700'), letterSpacing: 0.6 }]}>{options[0].kind ? t('OTHER OPTIONS WITH THE SAME ACTIVE') : t('OTHER OPTIONS, ALSO 100% SAFE FOR YOU')}</Text>
              {options.map(o => (
                <Pressable key={o.product.id} onPress={() => onPick(o.product)} style={({ pressed }) => [styles.tileRow, { ...glassCard(C), opacity: pressed ? 0.85 : 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t(o.label, o.params ? { active: t(o.params.active || '') } : undefined)}</Text>
                    <Text style={[GTYPE.bodyStrong, { color: C.text }]} numberOfLines={2}>{o.product.brand} {o.product.name}</Text>
                    {o.note ? <Text style={[GTYPE.caption, { color: C.textSecondary, lineHeight: 17, marginTop: 2 }]}>{t(o.note)}</Text> : null}
                  </View>
                  <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('Use this')}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <RButton outline title="Use my own product" onPress={onOwn} />
          {onFinished && s.product_id ? (
            <Pressable onPress={onFinished} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: SPACING.md }}>
              <Text style={[GTYPE.caption, { color: C.primary, ...GFW('700') }]}>{t('My product is finished')}</Text>
            </Pressable>
          ) : null}
            </>
          ) : (
            <Pressable onPress={() => setChangeOpen(true)} accessibilityRole="button" accessibilityState={{ expanded: false }} style={({ pressed }) => [styles.tileRow, { ...glassCard(C), flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.85 : 1 }]}>
              <Text style={[GTYPE.bodyStrong, { color: C.text, flex: 1 }]}>{t('Change product')}</Text>
              <Ionicons name="chevron-forward" size={16} color={C.muted} />
            </Pressable>
          )}
        </ScrollView>
      ) : null}
    </BottomSheetModal>
  )
}

const styles = liveStyles(() => StyleSheet.create({
  stepBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dash: { flexDirection: 'row', alignItems: 'center', gap: SPACING.lg, marginTop: SPACING.md },
  dashTitle: { ...GFW('700'), letterSpacing: -0.4, fontSize: 26, lineHeight: 30 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: C.primary, borderRadius: 18, padding: SPACING.lg, marginTop: SPACING.lg },
  segment: { flexDirection: 'row', borderRadius: 999, padding: 4 },
  segmentItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 999 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, borderWidth: 1, borderRadius: 18, padding: SPACING.md },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  miniChip: { fontSize: 11, ...GFW('700'), borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  warnDot: { width: 8, height: 8, borderRadius: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  bottomSheet: { backgroundColor: C.solid || C.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: SPACING.xl, paddingBottom: SPACING.xxxl },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.border, marginBottom: SPACING.lg },
  bestBox: { borderRadius: 16, padding: SPACING.md, gap: 6 },
  sheetTitle: { ...GFW('700'), letterSpacing: -0.4, fontSize: 24, lineHeight: 30 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm },
  scroll: { paddingHorizontal: SPACING.xl, paddingBottom: SPACING.xxxl },
  footer: { paddingHorizontal: SPACING.xl, paddingTop: SPACING.md, paddingBottom: SPACING.md },
  title: { ...GFW('700'), letterSpacing: -0.4, fontSize: 30, lineHeight: 36, marginTop: SPACING.xs },
  section: { fontSize: 12, ...GFW('700'), letterSpacing: 1.1, marginTop: SPACING.xxl, marginBottom: SPACING.sm },
  how: { flexDirection: 'row', gap: SPACING.md, alignItems: 'flex-start', marginBottom: SPACING.lg },
  pickNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  timeDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, marginTop: 3 },
  timeLine: { width: 2, flex: 1, marginTop: 2 },
  quizBar: { height: 3, borderRadius: 2, marginTop: 6, overflow: 'hidden' },
  tileRow: { borderWidth: 1, borderRadius: 16, padding: SPACING.md },
  howNum: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bar: { height: 6, borderRadius: 999, overflow: 'hidden', marginTop: SPACING.lg },
  rbutton: { height: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACING.lg },
  premium: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  premiumText: { color: '#5E3F56', fontSize: 10, ...GFW('700'), letterSpacing: 1 },
  hero: { ...GFW('700'), letterSpacing: -0.4, fontSize: 44, lineHeight: 46, marginTop: SPACING.sm },
  serif: { ...GFW('700'), letterSpacing: -0.4, fontSize: 18 },
  card: { borderWidth: 1, borderRadius: 20, padding: SPACING.lg, gap: SPACING.md, marginTop: SPACING.lg },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACING.xl },
  dayCol: { alignItems: 'center', gap: 4 },
  dayDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  answers: { flexDirection: 'row', gap: SPACING.sm },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.md, paddingVertical: 4 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  issueBox: { borderWidth: 1, borderRadius: 12, padding: SPACING.sm, gap: 2, marginTop: 2 },
  issueActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  smallBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  sheet: { flex: 1, backgroundColor: C.solid || C.bg, paddingTop: SPACING.xl, paddingHorizontal: SPACING.xl },
  search: { borderWidth: 1, borderColor: C.border, borderRadius: 14, paddingHorizontal: 14, height: 46, color: C.text, backgroundColor: C.card, marginTop: SPACING.md },
  resultRow: { paddingVertical: SPACING.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  keyChip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  product: { ...GFW('600'), fontSize: 15 },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  badgeText: { fontSize: 11, ...GFW('700') },
  question: { ...GFW('700'), letterSpacing: -0.4, fontSize: 30, lineHeight: 36, marginTop: SPACING.sm },
  option: { borderRadius: 18, padding: SPACING.lg },
}))

// The kinds of product a step accepts: its categories, else its product's.
const ownCategories = step => (step?.cats?.length ? step.cats : step?.product?.category ? [step.product.category] : null)

// Her own product instead of the one we chose: her shelf first, then search.
// Only products of this step's kind: her shelf and the search (Lita, 2026-12-01).
function OwnProductPicker({ visible, userId, categories, onClose, onPick }) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  React.useEffect(() => {
    if (!visible) return
    let active = true
    const q = query.trim()
    const fits = p => !categories?.length || categories.includes(p.category)
    const run = q.length >= 2
      ? searchProducts(q, categories)
      : getMyProducts(userId).then(rows => rows.filter(r => r.product && fits(r.product)).map(r => r.product))
    const timer = setTimeout(() => run.then(r => active && setResults(r || [])).catch(() => active && setResults([])), 250)
    return () => { active = false; clearTimeout(timer) }
  }, [visible, query, userId, categories?.join()])
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[styles.title, { color: C.text, fontSize: 24 }]}>{t('Your own product')}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={t('Close')}><Ionicons name="close" size={24} color={C.text} /></Pressable>
        </View>
        <Text style={[GTYPE.caption, { color: C.muted, marginTop: 4 }]}>{query.trim().length >= 2 ? t('Search results') : t('From your products. Type to search the catalogue.')}</Text>
        <TextInput value={query} onChangeText={setQuery} placeholder={t('Search a product or brand')} placeholderTextColor={C.muted} style={styles.search} autoFocus />
        <ScrollView keyboardShouldPersistTaps="handled" style={{ marginTop: SPACING.md }}>
          {results.map(p => (
            <Pressable key={p.id} onPress={() => onPick(p)} style={styles.resultRow}>
              <Text style={[GTYPE.caption, { color: C.muted }]}>{p.brand}</Text>
              <Text style={[styles.product, { color: C.text }]}>{p.name}</Text>
            </Pressable>
          ))}
          {!results.length ? <Text style={[GTYPE.caption, { color: C.muted, marginTop: SPACING.lg }]}>{t('No products yet.')}</Text> : null}
        </ScrollView>
      </View>
    </Modal>
  )
}
