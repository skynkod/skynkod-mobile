import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'
import * as Notifications from 'expo-notifications'
import { ramadanDay } from './ramadan'
import Constants from 'expo-constants'
import { getLocales } from 'expo-localization'
import { translate, SUPPORTED_LANGUAGES } from './i18n'
import { sosTitle } from './sos-plan'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

// ask = false only checks: used after she said "Not now" at onboarding.
export const requestNotificationPermissions = async (ask = true) => {
  try {
    const { status: existing } = await Notifications.getPermissionsAsync()
    let status = existing
    if (existing !== 'granted' && ask) {
      const response = await Notifications.requestPermissionsAsync()
      status = response.status
    }
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.DEFAULT,
      })
    }
    return status === 'granted'
  } catch (error) {
    console.warn('Notification permission error:', error)
    return false
  }
}

export const getExpoPushToken = async () => {
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId })
    return data
  } catch (error) {
    console.warn('Push token error:', error)
    return null
  }
}

// Reminders speak the app's language and open the right page when tapped.
// Same choice as the app (LanguageContext): the language picked in Settings,
// else the phone's language when the app speaks it, else English.
const lang = async () => {
  const saved = await AsyncStorage.getItem('skynkod_language').catch(() => null)
  if (SUPPORTED_LANGUAGES.includes(saved)) return saved
  try {
    const code = getLocales()[0]?.languageCode
    return SUPPORTED_LANGUAGES.includes(code) ? code : 'en'
  } catch {
    return 'en'
  }
}
// A reminder's title and body in her language (texts in utils/i18n-fr/rekod.js).
const say = (l, { title, body }, vars) => ({ title: translate(l, title, vars), body: translate(l, body, vars) })
// Every reminder, simple and useful (Lita, 2026-10-25): a title that says what
// it is, one line that says what to do. No emoji, no promise on the skin.
const COPY = {
  morning: { title: 'Morning check-in', body: 'How is your skin today? Then your morning routine.' },
  evening: { title: 'Evening routine', body: 'Cleanse, then your evening routine.' },
  // 21:00, only if no evening step is ticked yet (Lita, 2026-10-27).
  eveningNudge: { title: 'Evening routine', body: 'Not done yet? Two minutes before bed is enough.' },
  eveningRamadan: { title: 'Evening routine', body: 'Your evening routine, and enough water before bed.' },
  water: { title: 'Water', body: 'Time for a glass of water.' },
  // The Rekod nights: what to put on tonight.
  exfoliation: { title: 'Tonight: exfoliation', body: 'Your exfoliant, then your cream. No retinol tonight.' },
  retinoid: { title: 'Tonight: retinol', body: 'Retinol on dry skin, then your cream.' },
  azelaic: { title: 'Tonight: azelaic acid', body: 'Azelaic acid, then your cream.' },
  gentle: { title: 'Tonight: your treatment', body: 'Your gentle treatment, then your cream.' },
  repair: { title: 'Tonight: repair', body: 'Your repair serum, then your cream. No strong actives.' },
  reset: { title: 'Tonight: rest', body: 'Just cleanser and cream tonight.' },
  reacting: { title: 'Tonight: gentle', body: 'Your skin is reacting: cleanser and cream only, no strong actives.' },
  // The 7-day plan.
  sosMorning: { title: 'Day {day} of 7 · {name}', body: 'Open your plan for today.' },
  sosEvening: { title: 'Tonight: gentle', body: 'Cleanser and cream only, as in your plan.' },
  sosBack: { title: 'Tonight: a product comes back', body: 'Tonight, {what} come back into your routine.' },
  // Added to the morning reminder on their day.
  rekodReview: 'Your Rekod review is ready.',
  dekodDay: 'Time for your weekly Dekod scan.',
  patchTest: 'Your 7-day patch test is done: tell us how it went.',
  purgeCheck: 'Your spots after a new product: tell us how it’s going.',
}

const scheduleDaily = async (id, title, body, hour, minute, screen) => {
  try {
    await Notifications.cancelScheduledNotificationAsync(id)
  } catch (_) {}
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title, body, sound: true, data: screen ? { screen } : {} },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    })
  } catch (error) {
    console.warn(`Schedule ${id} error:`, error)
  }
}


// Water: one gentle reminder at 15:00; 11:00 and 18:00 only if she asks (Notifications).
export const WATER_TIMES = [[15, 0], [11, 0], [18, 0]]
export const scheduleWaterReminders = async (userId, extra = false) => {
  const l = await lang()
  for (let i = 0; i < (extra ? 3 : 1); i += 1) {
    const water = say(l, COPY.water)
    await scheduleDaily(`water-${i}-${userId}`, water.title, water.body, WATER_TIMES[i][0], WATER_TIMES[i][1], 'Home')
  }
}
export const cancelWaterReminders = async (userId) => {
  for (let i = 0; i < WATER_TIMES.length; i += 1) await Notifications.cancelScheduledNotificationAsync(`water-${i}-${userId}`).catch(() => {})
}


const cancel = id => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})

// ---------- All the reminders, at most 3 a day (Lita's audit, 2026-10-24) ----------
// Morning (check-in + routine, with the day's extras), 15:00 one water
// reminder (11:00 and 18:00 only if she asks), evening (or the Rekod night).
// Rekod, Dekod, the Koda box and the 7-day plan replace the day's reminder
// instead of adding one.
// Notifications audit (2026-10-25): morning and evening are planned day by day
// for the next 4 weeks, so each one says what that day really holds (the Rekod
// week of that day, a rest week, her skin reacting today, a review that's due),
// at the times she chose. Re-planned at each app start and whenever something
// changes; after 4 weeks without opening the app, they stop rather than guess.
const DAYS_AHEAD = 28
export const DEFAULT_TIMES = { morningTime: '08:00', eveningTime: '19:30' }
export const getReminderPrefs = async (userId) => ({
  morningReminder: true, eveningReminder: true, waterReminder: true, waterExtra: false, ...DEFAULT_TIMES,
  ...JSON.parse((await AsyncStorage.getItem(`notifications_${userId}`).catch(() => null)) || '{}'),
})
const hm = text => { const [h, m] = String(text || '').split(':').map(Number); return [Number.isFinite(h) ? h : 8, Number.isFinite(m) ? m : 0] }
const dayIds = userId => Array.from({ length: DAYS_AHEAD }, (_, d) => [`am-${d}-${userId}`, `pm-${d}-${userId}`]).flat()
// The 21:00 nudge is named by its date, so ticking a step can cancel tonight's.
const NUDGE_AT = [21, 0]
const dayKey = date => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
const nudgeId = (userId, date) => `pmf-${dayKey(date)}-${userId}`
export const cancelEveningNudge = async (userId, date = new Date()) => {
  await Notifications.cancelScheduledNotificationAsync(nudgeId(userId, date)).catch(() => {})
}

export const syncSmartReminders = async (userId) => {
  if (!userId) return
  try {
    const { status } = await Notifications.getPermissionsAsync()
    if (status !== 'granted') return
    const l = await lang()
    const prefs = await getReminderPrefs(userId)
    const { getRekodPlan, nightOnDate, treatmentOnDate, patternFromRoutine } = await import('./rekod')
    const { getActivePlan } = await import('./emergency-state')
    const { getDekodResults } = await import('./dekod')
    const { isPremiumUser } = await import('./premium')
    const { currentSkinState, isReactiveState } = await import('./skin-state')
    const { getUserRoutines } = await import('./routines-service')
    const { getPurgeChecks } = await import('./purge-check')
    const { followUpDate } = await import('./purge-core')
    const { getPatchState } = await import('./patch-test')
    const { getDayProgress } = await import('./routine-log')
    const eveningDone = await getDayProgress(userId).then(p => p.evening.size > 0).catch(() => false)
    const { isShortTonight } = await import('./short-evening')
    const shortTonight = await isShortTonight(userId).catch(() => false)
    const { testMorning } = await import('./patch-core')
    const [rekod, sos, scans, premium, skin, routines, purges, patches] = await Promise.all([
      getRekodPlan(userId).catch(() => null),
      getActivePlan(userId).catch(() => null),
      getDekodResults(userId, 1).catch(() => []),
      isPremiumUser(userId).catch(() => false),
      currentSkinState(userId).catch(() => null),
      getUserRoutines(userId).catch(() => null),
      getPurgeChecks(userId).catch(() => ({})),
      getPatchState(userId).catch(() => ({})),
    ])

    // Clear everything this function owns, old ids included.
    const ids = [`morning-${userId}`, `journal-${userId}`, `evening-${userId}`, `recap-weekly-${userId}`, `dekod-weekly-${userId}`, `rekod-checkin-${userId}`, ...dayIds(userId)]
    for (let i = 0; i < 7; i += 1) ids.push(`morning-${i}-${userId}`, `rekod-night-${i}-${userId}`)
    for (let d = 0; d < 21; d += 1) ids.push(`sos-day-${d}-${userId}`, `sos-evening-${d}-${userId}`)
    for (const id of ['mask', 'fragrance', 'vitaminC', 'scrub', 'exfoliant', 'acid', 'retinoid']) ids.push(`sos-back-${id}-${userId}`)
    for (let d = -1; d <= DAYS_AHEAD; d += 1) ids.push(nudgeId(userId, new Date(Date.now() + d * 86400000)))
    for (const id of ids) await cancel(id)
    await cancelWaterReminders(userId)

    const now = new Date()
    const at = (date, [h, m]) => { const d = new Date(date); d.setHours(h, m, 0, 0); return d }
    const once = (id, { title, body }, date, screen) => (date > now ? Notifications.scheduleNotificationAsync({
      identifier: id, content: { title, body, sound: true, data: { screen } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
    }).catch(() => {}) : Promise.resolve())
    const dayOf = d => new Date(now.getFullYear(), now.getMonth(), now.getDate() + d)
    const sameDay = (a, b) => a.toDateString() === b.toDateString()

    // The 7-day plan: its calm days and the evenings products come back.
    const sosStart = sos ? new Date(sos.startedAt) : null
    const sosDay = date => (sos ? Math.floor((new Date(date.toDateString()) - new Date(sosStart.toDateString())) / 86400000) : -1)
    const back = {}
    for (const r of sos?.schedule || []) if (!r.again) back[r.day] = r.id
    const sosLast = sos ? Math.min(20, Math.max(7, ...Object.keys(back).map(Number))) : -1
    const BACK_WHAT = { mask: 'masks', fragrance: 'fragranced products', vitaminC: 'vitamin C', scrub: 'scrubs', exfoliant: 'exfoliants', acid: 'acids', retinoid: 'retinol (one night out of two)' }

    // Rekod: Premium follows the plan week by week; without Premium the routine
    // is frozen, so the nights come from the saved routine (like Home).
    const evening = (routines?.success ? routines.data : [])?.find(r => r.type === 'evening')?.steps || []
    // A programme begun during the free period keeps adapting to its end (Lita, 2026-12-02).
    const { freeToFinish } = await import('./rekod-schedule')
    const { PAYWALL_STARTS } = await import('./premium')
    const rekodOn = premium || (rekod && freeToFinish(rekod, PAYWALL_STARTS))
    const frozen = rekod && !rekodOn ? patternFromRoutine(evening) : null
    const MON_FIRST = [1, 2, 3, 4, 5, 6, 0]
    const rekodNight = date => (frozen ? frozen[MON_FIRST.indexOf(date.getDay())] : nightOnDate(rekod, date, now))
    // The Rekod review: weekly on her start weekday; every 4 weeks in maintenance.
    const reviewDue = date => {
      if (!rekod || !rekodOn) return false
      if (rekod.maintenance) {
        const last = rekod.checkins?.[rekod.checkins.length - 1]
        const from = Math.max(new Date(rekod.maintenanceSince || rekod.startedAt).getTime(), last ? new Date(last.at).getTime() : 0)
        return sameDay(date, new Date(from + 28 * 86400000)) || (date > new Date(from + 28 * 86400000) && sameDay(date, dayOf(0)))
      }
      return date.getDay() === new Date(rekod.startedAt).getDay() && date >= new Date(new Date(rekod.startedAt).getTime() + 7 * 86400000)
    }
    const reactingToday = isReactiveState(skin?.states)
    // "Purging or a reaction?": the 4- and 8-week follow-ups, in the morning reminder of their day.
    const purgeDates = Object.values(purges || {}).map(followUpDate).filter(Boolean)
    // "New product" mode: the morning after a patch test.
    const patchDates = Object.values(patches?.tests || {}).filter(x => !x.result).map(testMorning)

    for (let d = 0; d < DAYS_AHEAD; d += 1) {
      const date = dayOf(d)
      const sd = sosDay(date)
      // Morning.
      const extras = [
        date.getDay() === 0 && scans?.length && premium ? translate(l, COPY.dekodDay) : null,
        reviewDue(date) ? translate(l, COPY.rekodReview) : null,
        purgeDates.some(f => sameDay(f, date)) ? translate(l, COPY.purgeCheck) : null,
        patchDates.some(f => sameDay(f, date)) ? translate(l, COPY.patchTest) : null,
      ].filter(Boolean)
      if (sos && sos.phase !== 'return' && sd >= 0 && sd < 7) await once(`am-${d}-${userId}`, say(l, COPY.sosMorning, { day: sd + 1, name: sosTitle(x => translate(l, x), sos.situation.title) }), at(date, hm(prefs.morningTime)), 'Emergency')
      else if (prefs.morningReminder) await once(`am-${d}-${userId}`, { title: translate(l, COPY.morning.title), body: [translate(l, COPY.morning.body), ...extras].join(' ') }, at(date, hm(prefs.morningTime)), 'Home')
      else if (extras.length) await once(`am-${d}-${userId}`, { title: 'Skynkod', body: extras.join(' ') }, at(date, [10, 0]), 'Home')
      // Evening.
      let body = null
      let screen = 'Home'
      if (sos && sd >= 0 && sd <= sosLast) body = back[sd] ? say(l, { title: COPY.sosBack.title, body: COPY.sosBack.body.replace('{what}', BACK_WHAT[back[sd]]) }) : say(l, COPY.sosEvening)
      else if (prefs.eveningReminder && rekod) {
        const night = rekodNight(date)
        const strong = night === 'retinoid' || night === 'exfoliation'
        const treatment = treatmentOnDate(rekod, date, now)
        body = say(l, d === 0 && strong && reactingToday ? COPY.reacting : COPY[night === 'retinoid' && treatment !== 'retinol' ? treatment : night])
        screen = 'Rekod'
      } else if (prefs.eveningReminder) body = say(l, d === 0 && reactingToday ? COPY.reacting : ramadanDay(date) ? COPY.eveningRamadan : COPY.evening)
      // "Short version tonight" already chosen: no reminder about tonight's actives.
      if (d === 0 && shortTonight) body = null
      if (body) await once(`pm-${d}-${userId}`, body, at(date, hm(prefs.eveningTime)), screen)
      // The nudge: only after an earlier reminder, and not if tonight is already ticked.
      const [eh, em] = hm(prefs.eveningTime)
      if (body && prefs.eveningReminder && eh * 60 + em < NUDGE_AT[0] * 60 && !(d === 0 && eveningDone)) await once(nudgeId(userId, date), say(l, COPY.eveningNudge), at(date, NUDGE_AT), screen)
    }

    // Water: one at 15:00, the other two only if she asked for them.
    if (prefs.waterReminder) await scheduleWaterReminders(userId, prefs.waterExtra)
  } catch (error) {
    console.warn('Reminders error:', error)
  }
}
