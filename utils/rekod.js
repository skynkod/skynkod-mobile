// Rekod: the premium programme that builds a routine of proven actives for one
// goal, then introduces them week after week ("skin cycling").
//
// Everything here follows docs/rekod/regles-rekod.html, written to be reviewed
// by a dermatologist or pharmacist. Deterministic rules only: no AI decides.

import { supabase } from './supabase'
import { findIngredients, productMatch, isUnsuitable, getIngredient } from './ingredients-guide'
import { allProductsByCategory, getMyProducts, addToMyProducts, getProductsByIds, isMedicine } from './catalog'
import { saveRoutine } from './routines-service'
import { getUserProfile } from './supabase'
import { engineProfile } from './skin-quiz'
import { getPausedProducts } from './paused-products'
import { getProductReactions } from './journal-day'
import { isRemover, removerPrefer, REMOVER_ACTION } from './removers'
import { fitsConcern, GENTLE_CONCERNS } from './buy-advice'
import { textureFor, planPrecautions, morningCleanse, isThermal, isRich, isV2 } from './rekod-schedule'
import { planMix, amChoice, acidWant, MIX_WANT } from './rekod-mix'
import { careFor, hiddenGauges, doctorStep } from './rekod-care'
import { sunscreenOk, tintTip, TINT_TIP, spfOf } from './sunscreen'
import { loadState } from './cloud-state'
import { purgeRunning } from './purge-core'
import { skinDay } from './skin-day'
import {
  GOALS, INCOMPATIBLE, conflictWith, goalOf, goalsTitle, goalsOf,
  planWeeks, calmPhase, planWhy, NIGHTS, treatmentOf, nightInfo,
  rekodKey, START, isReactive, nightCounts, resting, weekPattern,
  JS_DAY, tonightNight, weekOf, checkInDue, applyCheckIn, projectRekod, introWeeks, retinoidRung,
  pausePlan, resumePlan, applyMidReview,
} from './rekod-schedule'
export {
  GOALS, INCOMPATIBLE, conflictWith, goalOf, goalsTitle, planWeeks,
  calmPhase, planWhy, NIGHTS, treatmentOf, nightInfo, rekodKey,
  isReactive, nightCounts, resting, weekPattern, tonightNight, weekOf,
  checkInDue, applyCheckIn, projectRekod, shiftedTo, nightOnDate, treatmentOnDate, retinolChoice,
  RETINOID_RUNGS, retinoidRung, stepUpReady, applyStepUp, stepUpLater, isV2, midReviewDue, midWeek, gentleStart,
} from './rekod-schedule'

// ---------- Choosing products ----------

// `ids` present in the product; for an active, high enough in the list to matter
// (the tail of an INCI list is under ~1%).
// Routines, options and alternatives never pick a medicine by themselves (Lita, 2026-12-01).
const skincareByCategory = async (categories) => (await allProductsByCategory(categories)).filter(p => !isMedicine(p))
const has = (product, ids, maxPos = 99) => findIngredients(product).some(f => ids.includes(f.entry.id) && f.pos <= maxPos)
const STRONG = ['retinol', 'glycolic', 'salicylic', 'lactic', 'mandelic', 'benzoyl', 'azelaic']
// A gentle step never hides a strong active (audit 2026-10-25: a "retinol
// cream" was picked as the day cream). A retinoid counts wherever it sits in
// the list, the others in the first 12; the name gives it away too.
const strongName = p => /retin(ol|al|oid)|\bAHA\b|\bBHA\b|\bPHA\b|peel|glycolic|salicylic|lactic|mandelic|azelaic|exfoli/i.test(p?.name || '')
const isStrong = p => has(p, ['retinol']) || has(p, STRONG, 12) || strongName(p)
// Concentrated vitamin C stings reactive skin: only where it's the step's own active.
const strongVitC = p => has(p, ['vitaminc'], 5) || /vitamin\s?c\b|vit\.?\s?c\b|ascorbic/i.test(p?.name || '')
// Actives that shouldn't come twice in one routine (vitamin C in the morning
// and again at night, two acids…): each one has a single step.
const ONCE = ['vitaminc', 'retinol', 'glycolic', 'salicylic', 'lactic', 'mandelic', 'azelaic', 'bakuchiol', 'arbutin', 'txa', 'kojic', 'benzoyl']
// L-ascorbic acid itself, not a derivative (3-O-ethyl ascorbic acid is one).
const pureVitC = p => /ascorbic acid/i.test((p?.ingredients_text || '').replace(/(3-o-)?ethyl ascorbic acid/gi, ''))
// Basics every product has: never the reason a product is "similar".
const BASICS = ['glycerin', 'hyaluronic', 'dimethicone', 'petrolatum', 'squalane', 'shea', 'aloe', 'vitamine', 'allantoin', 'jojoba']
const harsh = p => has(p, ['sls', 'scrub', 'alcohol', 'fragrance', 'essentialoils']) || /scrub|exfoli|peel/i.test(p?.name || '')

// What each step looks for, per goal. `want` = guide ingredient ids.
const morningSerum = { clear: ['niacinamide'], antiaging: ['vitaminc', 'peptides'], spots: ['vitaminc', 'niacinamide', 'arbutin'], glow: ['vitaminc'], pores: ['niacinamide'], calm: ['niacinamide', 'centella', 'panthenol'], hydration: ['hyaluronic', 'polyglutamic'] }
const repairFor = { antiaging: ['peptides'], spots: ['txa', 'arbutin', 'niacinamide'], calm: ['ceramides', 'panthenol', 'centella'], hydration: ['hyaluronic', 'ceramides'] }

// A paid programme only proposes products that are 100% safe for this person:
// a full ingredient list, and nothing the engine flags for her skin (fungal
// acne triggers, rosacea triggers, pore-cloggers for acne, allergies,
// pregnancy…). If nothing qualifies, the step stays empty rather than unsafe.
export const isSafeFor = (product, profile) => {
  if (!product?.ingredients_text) return false
  const m = productMatch(product, profile || {})
  return !m.partial && !isUnsuitable(m) && !m.avoid.length && !(m.triggers || []).length && !(m.care || []).length
}

// What makes a product less than 100% safe for this person, in plain words.
// level: 'watch' (small amount or mild) · 'patch' (worth a patch test).
export const safetyIssues = (product, profile) => {
  const m = productMatch(product, profile || {})
  return (m.triggers || []).filter(t => t.level !== 'avoid').map(t => ({ level: t.level, text: t.text, detail: t.detail || '' }))
}

// Second choice when nothing is 100% safe: never a product the engine says to
// avoid, never one with an unknown ingredient list; only mild, explained issues.
const isAcceptable = (product, profile) => {
  if (!product?.ingredients_text) return false
  const m = productMatch(product, profile || {})
  const personal = (m.care || []).filter(c => !(m.triggers || []).includes(c))
  return !m.partial && !isUnsuitable(m) && !personal.length && (m.triggers || []).every(t => t.level === 'watch' || t.level === 'patch')
}

// Order of choice, for every step:
//   1. 100% safe with the wanted active, 2. 100% safe without it (when the active
//   is only a preference, like ceramides in a moisturizer), and only then
//   3. the mildest "not 100% safe" one. `level` limits to 'safe' or 'acceptable'.
const pickFrom = (candidates, profile, { want = [], wantRequired = false, avoidHarsh = false, noStrong = false, exclude = [], avoid = [], reject = null, prefer = null, strictOnly = false, level = null, v2 = false, also = [], soft = null } = {}) => {
  const skip = avoid.filter(a => !want.includes(a))
  // Lash and brow serums aren't skincare (removed from the catalogue 2026-10-25);
  // this guards future imports. An eye serum that also helps lashes stays.
  const base = candidates.filter(p => p && !exclude.includes(p.id) && (!avoidHarsh || !harsh(p)) && !(reject && reject(p))
    && !(p.category === 'eye care' && /eyelash|lash (and|&) brow|brow serum|mascara|sourcil|\bcils\b/i.test(p.name || ''))
    && (!noStrong || (!isStrong(p) && (want.includes('vitaminc') || !strongVitC(p))))
    && (!skip.length || !has(p, skip, 8)))
  // The active must be one of the first ingredients, not a trace.
  const withActive = want.length ? base.filter(p => has(p, want, 8)) : base
  const pools = want.length && !wantRequired ? [withActive, base] : [withActive]
  // Rekod v2 (Lita, 2026-12-02): a product with two of the day's chosen actives comes
  // first, then the one where the active sits higher in the list (a better dose); the
  // texture is a bonus, not a rule; ties go to the gentlest, not the oldest product.
  const posOf = p => Math.min(99, ...findIngredients(p).filter(f => want.includes(f.entry.id)).map(f => f.pos))
  const rank = p => (productMatch(p, profile || {}).score || 0) + (prefer && prefer(p) ? 100 : 0)
    + (v2 ? (soft && soft(p) ? 20 : 0) + also.filter(a => !want.includes(a) && has(p, [a], 8)).length * 15 + (want.length ? Math.max(0, 8 - posOf(p)) * 2 : 0) : 0)
  const gentleness = p => findIngredients(p).reduce((a, f) => a + (f.entry.irritancy || 0), 0)
  // Ties go to the lowest id: the same profile always gets the same product.
  const best = list => list.map(p => ({ p, score: rank(p), irr: v2 ? gentleness(p) : 0 })).sort((a, b) => b.score - a.score || a.irr - b.irr || a.p.id - b.p.id)[0]?.p || null
  if (level !== 'acceptable') {
    for (const pool of pools) {
      const safe = best(pool.filter(p => isSafeFor(p, profile)))
      if (safe) return safe
    }
    if (strictOnly || level === 'safe') return null
  }
  // Nothing 100% safe: the mildest acceptable one, fewest issues first.
  for (const pool of pools) {
    const ok = pool.filter(p => isAcceptable(p, profile))
    const mild = ok.map(p => ({ p, n: safetyIssues(p, profile).reduce((a, i) => a + (i.level === 'patch' ? 3 : 1), 0), score: rank(p) }))
      .sort((a, b) => a.n - b.n || b.score - a.score || a.p.id - b.p.id)[0]?.p
    if (mild) return mild
  }
  return null
}

// Products Rekod never brings back (integration audit, 2026-10-25): the ones
// she stopped, paused, or that her journal links to a reaction.
const offLimits = async (userId) => {
  const [paused, stopped, reactions] = await Promise.all([
    getPausedProducts(userId).catch(() => []),
    supabase.from('skin_events').select('product_id').eq('user_id', userId).eq('kind', 'stopped').then(r => r.data || [], () => []),
    getProductReactions(userId).catch(() => []),
  ])
  return new Set([...paused.map(p => String(p.id)), ...stopped.map(e => String(e.product_id)), ...reactions.map(r => String(r.product?.id))])
}

// The user's own products first, then the catalogue.
const chooser = async (userId, profile, pref = 'own', v2 = false) => {
  const banned = await offLimits(userId).catch(() => new Set())
  const allowed = p => !banned.has(String(p.id))
  const mine = pref === 'new' ? [] : (await getMyProducts(userId).catch(() => [])).filter(r => r.status !== 'to_buy' && r.product && allowed(r.product)).map(r => r.product)
  const cache = {}
  const used = []
  const usedActives = new Set()
  return async (categories, opts = {}) => {
    // Each treatment step gets its own product (the same serum isn't both the
    // treatment and the repair), and each strong active comes once (eyes and
    // lips are their own small areas and don't count).
    const face = !categories.some(c => c === 'eye care' || c === 'lip care')
    const o = { ...opts, v2, exclude: opts.unique ? used : [], avoid: opts.unique && face ? [...usedActives] : [] }
    const ownList = mine.filter(p => categories.includes(p.category))
    const key = categories.join('|')
    // A catalogue that didn't load is an error, never "no product": an empty answer
    // would save an empty routine over the right one (audit 2026-12-02).
    cache[key] = cache[key] || (await skincareByCategory(categories)).filter(allowed)
    // Her own 100% safe product, else a 100% safe one from the catalogue; a
    // "not 100% safe" product only when nothing safe exists anywhere.
    const own = pickFrom(ownList, profile, { ...o, level: 'safe' })
    let found = own || pickFrom(cache[key], profile, { ...o, level: 'safe' })
    let ownMild = null
    if (!found && !o.strictOnly) {
      ownMild = pickFrom(ownList, profile, { ...o, level: 'acceptable' })
      found = ownMild || pickFrom(cache[key], profile, { ...o, level: 'acceptable' })
    }
    if (found && opts.unique) {
      used.push(found.id)
      if (face) findIngredients(found).filter(f => ONCE.includes(f.entry.id) && f.pos <= 8).forEach(f => usedActives.add(f.entry.id))
    }
    return found ? { product: found, owned: found === own || found === ownMild, issues: isSafeFor(found, profile) ? [] : safetyIssues(found, profile) } : null
  }
}

// Eyes and lips: in every routine, but optional (Lita, 2026-10-27): not counted, easy to skip.
const OPTIONAL_STEP = { optional: true, optionalNote: 'optional' }
// Her treatments' own needs (rulebook section 6), said on the step they change.
const ISO_CREAM_WHY = 'Isotretinoin dries the skin a lot: a richer cream, morning and evening. No waxing during your treatment and for 6 months after.'
const ISO_LIPS_WHY = 'Isotretinoin dries the lips a lot: apply morning and evening, and again during the day. Not optional.'
const PHOTO_SPF_WHY = 'Essential with your antibiotic: it makes your skin burn faster. Reapply every 2 hours when you are outside.'
const THERMAL_WHY = 'No cleanser in the morning: your evening cleanse is enough, and your skin keeps its own protective oils. A mist of thermal water, then pat dry.'
const thermalStep = (choice, extra = {}) => (choice
  ? stepFrom('thermal', 'Thermal water', choice, { cats: ['toner'], why: THERMAL_WHY, ...extra })
  : { key: 'thermal', action: 'Thermal water', product: 'Thermal water or lukewarm water', product_id: null, image_url: null, owned: false, days: null, acks: null, issues: [], want: [], why: THERMAL_WHY, keys: [], cats: ['toner'], ...extra })
const BENZOYL_WHY = 'A thin layer on the whole area where you break out, not only on the spots: that is what stops the next ones. It can bleach fabrics: a white pillowcase helps.'
const creamExtra = profile => (profile.isotretinoin ? { why: ISO_CREAM_WHY } : {})
// The sunscreen's why: her antibiotic first, then the tinted tip and heat with melasma (rulebook X6, T2, T5).
const MELASMA_HEAT = 'Heat (sauna, hammam, hot sport) can darken melasma too.'
const spfExtra = (profile) => {
  const extra = [tintTip(profile) && TINT_TIP, (profile.skin_conditions || []).includes('Melasma') && MELASMA_HEAT].filter(Boolean)
  if (!profile.photosensitive && !extra.length) return {}
  return { why: [profile.photosensitive ? PHOTO_SPF_WHY : ROLE_WHY.sunscreen, ...extra].join(' ') }
}
// Combination skin: salicylic acid where it's needed (dermatologists' practice, rulebook C4).
const ZONE_T_TIP = 'Combination skin: only on your T-zone and where you break out, not on dry cheeks.'
// Milia: light eye care only (dermatologists' practice, rulebook Y5).
const MILIA_TIP = 'With milia, a light eye cream only: no rich balm around the eyes.'

// What matters most for her eyes, lips and neck (Lita, 2026-11-09): up to 2 picks per
// area choose those steps. Rulebook Y6–Y14: to be checked by the dermatologist.
const EYE_WANT = {
  'puffy-eyes': ['caffeine'],
  'dark-circles-blue': ['caffeine', 'peptides'],
  'dark-circles-brown': ['vitaminc', 'niacinamide'],
  'dark-circles-hollow': ['hyaluronic'],
  'eye-lines': ['argireline', 'matrixyl', 'copperpeptides', 'peptides'],
}
const EYE_TIP = {
  'puffy-eyes': 'Puffiness: apply it cool in the morning; caffeine helps for a few hours.',
  'dark-circles-brown': 'Brown circles fade slowly: give it 8 to 12 weeks, with sunscreen around the eyes.',
  'dark-circles-hollow': 'A cream can’t fill a hollow: it keeps the area smooth and hydrated. A doctor can tell you what helps.',
}
const LIP_WANT = {
  'chapped-lips': ['petrolatum', 'shea', 'ceramides', 'lanolin', 'panthenol'],
  'lips-peeling': ['petrolatum', 'shea', 'ceramides', 'lanolin', 'panthenol'],
  'angular-cheilitis': ['petrolatum', 'lanolin', 'panthenol'],
  'lips-lines': ['peptides', 'argireline', 'matrixyl'],
}
const LIP_TIP = {
  'angular-cheilitis': 'Cracked corners that last more than 2 weeks: see a doctor, it can need a treatment.',
  'chapped-lips': 'Dry lips: a thick layer at night, and don’t lick them.',
}
// Lita's big lip tip (2026-11-10): glycolic acid once a week to exfoliate, then a
// panthenol ointment to repair. Never on fragile, reactive or cracked lips: those
// get the repair part only.
const LIP_GLYCOLIC_TIP = 'Big tip, once a week instead of a scrub: on a night without retinol, a glycolic acid toner on your lips for a few seconds, rinse, then a thick layer of a panthenol ointment, like Bepanthen. Never on cracked or sore lips.'
const LIP_PANTHENOL_TIP = 'Big tip: to repair your lips, a thick layer of a panthenol ointment, like Bepanthen, at night.'
const LIPS_DARK_WHY = 'Darker lips: the sun deepens them. An SPF balm every morning, reapplied in the sun.'
// One retinol for all (Lita, 2026-11-10): always down to the neck; on the eye bone,
// never the eyelids; onto her lips only when they are in good shape. One short
// sentence (Lita, 2026-11-11), the details are in the How to start guide.
const retinoidAreasTip = (eyes, lips) => {
  const areas = ['your neck', eyes && 'a rice grain under each eye (never on the eyelids)', lips && "your lips if they aren't dry or cracked"].filter(Boolean)
  return `Then the same drop on ${areas.length > 1 ? `${areas.slice(0, -1).join(', ')} and ${areas[areas.length - 1]}` : areas[0]}.`
}
const NECK_SPF_TIP = 'On your neck too, every morning.'
const NECK_DARK_TIP = 'Darker, velvety patches on the neck can be linked to blood sugar: worth showing a doctor.'
const NECK_DRY_TIP = 'Down to your neck too.'
// Adds a tip to a step's extras without losing the one it has.
const withTip = (extra, tip) => (tip ? { ...extra, tip: [extra.tip, tip].filter(Boolean).join(' ') } : extra)
// The free basic routine (Lita, 2026-10-27): made for her at the end of sign-up,
// no actives (those are Rekod). Morning: cleanser, cream, SPF. Evening:
// makeup remover, cleanser, cream. Same safety rules as Rekod; her own products first.
export const buildBasicRoutine = async (userId, givenProfile) => {
  const profile = await loadProfile(userId).catch(error => { if (givenProfile) return givenProfile; throw error })
  const pick = await chooser(userId, profile, 'own')
  const gentle = { avoidHarsh: true, noStrong: true }
  const spf50 = p => /spf\s?50|\b50\s?\+|\bspf\s?50\+?/i.test(p.name || '')
  const cleanser = await pick(['cleanser'], { ...gentle, reject: isRemover })
  const remover = await pick(['cleanser'], { ...gentle, unique: true, reject: p => !isRemover(p), prefer: removerPrefer(profile) })
  const moisturizer = await pick(['moisturizer'], { ...gentle, unique: true, prefer: textureFor(profile) })
  const sunscreen = await pick(['sunscreen'], { ...gentle, prefer: spf50, reject: p => !sunscreenOk(p) })
  const thermal = morningCleanse(profile) ? null : await pick(['toner'], { ...gentle, reject: p => !isThermal(p) })
  // Isotretinoin: lips in the free routine too, and never optional (rulebook X1).
  const lipSpf = profile.isotretinoin ? await pick(['lip care'], { want: ['zincoxide', 'titanium', 'chemicalspf'], wantRequired: true, unique: true }) : null
  const lipBalm = profile.isotretinoin ? await pick(['lip care'], { ...gentle, unique: true, prefer: p => !/scrub|exfoli|gommage|mask|masque|sleeping/i.test(p.name || '') }) : null
  return {
    morning: [
      morningCleanse(profile) ? stepFrom('cleanser', 'Cleanse', cleanser, { cats: ['cleanser'], basic: true }) : thermalStep(thermal, { basic: true }),
      stepFrom('moisturizer', 'Moisturize', moisturizer, { cats: ['moisturizer'], basic: true, ...creamExtra(profile) }),
      stepFrom('sunscreen', 'SPF', sunscreen, { cats: ['sunscreen'], basic: true, ...spfExtra(profile) }),
      lipSpf && stepFrom('lips', 'Lips · SPF', lipSpf, { cats: ['lip care'], basic: true, why: ISO_LIPS_WHY }),
    ].filter(Boolean),
    evening: [
      remover && stepFrom('remover', REMOVER_ACTION, remover, { cats: ['cleanser'], basic: true }),
      stepFrom('cleanser', 'Cleanse', cleanser, { cats: ['cleanser'], basic: true }),
      stepFrom('moisturizer', 'Moisturize', moisturizer, { cats: ['moisturizer'], basic: true, ...creamExtra(profile) }),
      lipBalm && stepFrom('lips', 'Lips', lipBalm, { cats: ['lip care'], basic: true, why: ISO_LIPS_WHY }),
    ].filter(Boolean),
    toBuy: [cleanser, remover, moisturizer, sunscreen, thermal, lipSpf, lipBalm].filter(c => c && !c.owned).map(c => c.product),
  }
}

// Saves it only when she has no routine yet (replaying the sign-up never
// replaces her routines); the products she doesn't own go to "To buy".
export const startBasicRoutine = async (userId, givenProfile) => {
  const { data: existing } = await supabase.from('routines').select('id').eq('user_id', userId).limit(1)
  if (existing?.length) return null
  const routine = await buildBasicRoutine(userId, givenProfile)
  for (const type of ['morning', 'evening']) {
    const res = await saveRoutine(userId, type, routine[type])
    if (!res.success) throw new Error(res.error)
  }
  for (const product of routine.toBuy) await addToMyProducts(userId, product, 'to_buy').catch(() => {})
  return routine
}

// Her profile changed (a new allergy, a new skin type…): the steps Skynkod
// chose for her basic routine are chosen again with the same rules. The ones
// she picked herself (edited in the builder) stay as they are. Not with Rekod,
// which has its own refresh.
export const refreshBasicRoutine = async (userId, givenProfile) => {
  if (await getRekodPlan(userId).catch(() => null)) return false
  const { data: rows } = await supabase.from('routines').select('type, steps, created_at').eq('user_id', userId).order('created_at', { ascending: false })
  const fresh = await buildBasicRoutine(userId, givenProfile)
  let changed = false
  for (const type of ['morning', 'evening']) {
    const steps = (rows || []).find(r => r.type === type)?.steps || []
    if (!steps.some(st => st.basic)) continue
    // Skynkod's steps chosen again, in their order (the lips come and go with
    // isotretinoin, thermal water replaces the morning cleanser…); her own steps stay.
    const own = steps.filter(st => !st.basic)
    const next = fresh[type].map(n => own.find(o => o.key === n.key) || n)
    own.filter(o => !next.includes(o)).forEach(o => next.push(o))
    const sig = list => JSON.stringify(list.map(st => [st.key, st.product_id, st.product]))
    if (sig(next) !== sig(steps)) {
      const res = await saveRoutine(userId, type, next)
      if (!res.success) throw new Error(res.error)
      changed = true
    }
  }
  if (changed) for (const product of fresh.toBuy) await addToMyProducts(userId, product, 'to_buy').catch(() => {})
  return changed
}

// Why each step is there, in plain words. Active steps explain their main
// active from the ingredient guide instead.
const ROLE_WHY = {
  remover: 'Melts your sunscreen and makeup first, so your cleanser can clean the skin itself.',
  cleanser: 'Cleans gently without stripping, so your skin handles the actives better.',
  moisturizer: 'Locks in hydration and protects your skin barrier: the base of every result.',
  sunscreen: 'The step that protects your results: without it, actives can’t do their job.',
}

// The product's key ingredients (guide entries), the ones this step is for first.
const keyIngredients = (product, want = []) => {
  const found = findIngredients(product).map(f => f.entry).filter(e => e.goodFor?.length)
  const ranked = [...found.filter(e => want.includes(e.id)), ...found.filter(e => !want.includes(e.id))]
  return ranked.slice(0, 3).map(e => ({ id: e.id, name: e.name, what: e.what }))
}

const stepFrom = (key, action, choice, extra = {}, want = []) => {
  const keys = choice ? keyIngredients(choice.product, want) : []
  const main = keys.find(k => want.includes(k.id))
  return {
    key,
    action,
    product: choice ? `${choice.product.brand} ${choice.product.name}` : null,
    product_id: choice?.product.id || null,
    image_url: choice?.product.image_url || null,
    owned: !!choice?.owned,
    days: null,
    acks: null,
    issues: choice?.issues || [],
    want,
    why: !choice && key === 'sunscreen' ? 'No sunscreen in our catalogue is safe enough for your skin yet. Keep wearing one you know suits you every morning: your retinol and acid nights need it.'
      : !choice ? 'No product in our catalogue is safe enough for your skin for this step yet. We’re adding more every week.'
      : main ? `${main.name}: ${main.what}`
      // A base step whose ideal active isn't in any 100% safe product: say so honestly.
      : want.length && ROLE_WHY[key] && !['sunscreen'].includes(key) ? `${ROLE_WHY[key]} The ideal for your goals would also contain ${getIngredient(want[0])?.name?.toLowerCase() || want[0]}, but no product with it is 100% safe for your skin yet.`
      : ROLE_WHY[key] || (keys[0] ? `${keys[0].name}: ${keys[0].what}` : null),
    keys,
    ...extra,
  }
}

// Builds the Rekod routine for a plan: { morning: steps, evening: steps }.
// Evening steps carry `days`, so the Home routine shows the right products
// on the right nights.
// The skin answers always come fresh from the database: a safe routine must
// never be built on a profile that hasn't loaded yet.
// A profile that didn't load (offline) is an error, never an empty profile: an
// empty one would drop pregnancy, allergies and treatments (audit 2026-11-30).
const loadProfile = async (userId) => {
  const p = await getUserProfile(userId)
  if (!p) throw new Error('profile_not_loaded')
  return engineProfile(p)
}

// Her own answer to "does your skin react often?". Plans made before it was kept
// apart: their saved `sensitive` counted, unless it came from a reactive condition.
const sensitiveAnswer = plan => (plan.sensitiveAnswer != null ? !!plan.sensitiveAnswer : !!plan.sensitive && !plan.reactive)

export const buildRekodRoutine = async (userId, basePlan, givenProfile) => {
  const profile = await loadProfile(userId).catch(error => { if (givenProfile) return givenProfile; throw error })
  // The latest skin profile decides the precautions (a new diagnosis, a new treatment).
  const pregnantNow = ['pregnant', 'breastfeeding'].includes(profile?.pregnancy)
  const goalsIn = (basePlan.goals?.length ? basePlan.goals : [basePlan.goal])
  const plan = {
    // Reactive and sensitive follow her profile today: a condition she removed no
    // longer blocks exfoliation for good (audit 2026-12-02). Her own quiz answer
    // ("my skin reacts often") stays.
    ...basePlan, reactive: isReactive(profile), fragile: !!profile.fragile, sensitive: sensitiveAnswer(basePlan) || isReactive(profile) || !!profile.fragile, pregnant: pregnantNow,
    // The new sign-up answers (Lita, 2026-10-27): young skin, deeper tones, menopause.
    young: profile.ageRange === 0 && !goalsIn.some(g => ['antiaging', 'clear', 'spots'].includes(g)),
    deep: profile.tone != null && profile.tone >= 3,
    menopause: ['during', 'after'].includes(profile.menopause),
    // Rosacea, eczema, perioral dermatitis, deep spots, her treatments (rulebook section 6).
    ...planPrecautions(profile),
  }
  const v2 = isV2(plan)
  const pick = await chooser(userId, profile, plan.productPref, v2)
  const gentle = { avoidHarsh: true, noStrong: true }
  // Up to 3 goals: the first one sets the plan's pace, all of them choose the actives.
  const goals = plan.goals?.length ? plan.goals : [plan.goal]
  const union = lists => [...new Set(lists.flat().filter(Boolean))]
  const simple = plan.maintenance && plan.maintenanceMode === 'simple'
  // Red, inflamed spots: benzoyl peroxide on the spots, the dermatologists' first choice (AAD).
  // Not with a prescribed treatment, deep spots waiting for a dermatologist, or perioral dermatitis.
  // Chosen first: the gauges (v2) plan the whole day around it.
  const inflamed = (profile.acne_types || []).includes('Inflammatory') && !plan.fragile && !plan.cystic && !plan.perioral && !simple
  const spotProduct = inflamed ? await pick(['serum', 'exfoliant', 'moisturizer'], { want: ['benzoyl'], wantRequired: true, unique: true, strictOnly: true }) : null
  plan.inflamed = !!spotProduct
  // v2: every issue she ticked counts a little in the gauges, and gets its own care (rekod-care.js).
  if (v2) plan.hidden = hiddenGauges(profile, goals)
  const care = v2 ? careFor(profile) : null
  // v2: what the gauges chose for the whole day (rekod-mix.js).
  const mix = v2 ? planMix(plan) : null
  // Pure vitamin C (ascorbic acid) stings sensitive and reactive skin: a gentler
  // derivative (ascorbyl glucoside, tetrahexyldecyl ascorbate…) or niacinamide
  // instead (systematic review, JCAD 2025; Lita, 2026-10-27).
  const amWantV1 = plan.sensitive
    ? union([...goals.map(g => morningSerum[g]).flat(), 'niacinamide'])
    : union(goals.map(g => morningSerum[g]))
  // v2: the morning serum the gauges chose; azelaic acid isn't both the night and the morning.
  const amPick = v2 ? amChoice(plan, treatmentOf(plan) === 'azelaic') : null
  const amWant = v2 ? MIX_WANT[amPick] : amWantV1
  const moistWant = goals.some(g => g === 'calm' || g === 'hydration') ? ['ceramides'] : []
  // Pregnancy: no salicylic acid; a gentle AHA instead, so acne still gets an exfoliation night (audit 2).
  // Antibiotics by mouth make the skin burn faster: gentle acids only (rulebook X6).
  const exWantV1 = plan.sensitive || plan.deep || plan.menopause || plan.photosensitive ? ['mandelic', 'pha', 'lactic'] : plan.pregnant ? ['mandelic', 'lactic', 'glycolic'] : goals.some(g => g === 'clear' || g === 'pores') ? ['salicylic'] : ['glycolic', 'lactic']
  const repairBase = union(goals.map(g => repairFor[g])).length ? union(goals.map(g => repairFor[g])) : ['ceramides', 'panthenol', 'centella', 'peptides']
  // Red marks after spots: tranexamic acid first (systematic review 2022; Lita, 2026-10-27).
  const repairWantV1 = profile.redMarks ? union([['txa'], repairBase]) : repairBase
  const exWant = v2 ? acidWant(plan) : exWantV1
  // v2: the repair serum the gauges chose; red marks after spots still bring tranexamic acid first.
  const repairWant = v2 ? (profile.redMarks ? union([['txa'], MIX_WANT[mix.repair]]) : MIX_WANT[mix.repair]) : repairWantV1
  // SPF 50 from the name ("SPF 50", "50+", "SPF50"), never "150 ml".
  const spf50 = p => /spf\s?50|\b50\s?\+|\bspf\s?50\+?/i.test(p.name || '')

  // A cleanser that rinses, not a micellar water or a cleansing oil: those are the remover step.
  const cleanser = await pick(['cleanser'], { ...gentle, reject: isRemover })
  // Rekod's mornings always end with sunscreen: a remover every evening (Lita, 2026-10-25).
  const remover = await pick(['cleanser'], { ...gentle, unique: true, reject: p => !isRemover(p), prefer: removerPrefer(profile) })
  // unique: the repair step never repeats the day cream.
  const moisturizer = await pick(['moisturizer'], v2 ? { ...gentle, want: moistWant, unique: true, soft: textureFor(profile) } : { ...gentle, want: moistWant, unique: true, prefer: textureFor(profile) })
  // SPF 30 at least, with UVA protection (rulebook B2).
  const sunscreen = await pick(['sunscreen'], plan.sensitive ? { ...gentle, want: ['zincoxide', 'titanium'], prefer: spf50, reject: p => !sunscreenOk(p) } : { ...gentle, prefer: spf50, reject: p => !sunscreenOk(p) })
  // Eyes (essential, Lita 2026-10-24): peptides every day; lips: an SPF balm by day.
  const PEPTIDES = ['argireline', 'matrixyl', 'copperpeptides', 'peptides']
  const milia = (profile.skin_concerns || []).includes('Milia')
  const eyeReject = milia ? isRich : null
  // Her eye priorities choose the eye care (peptides when she has none).
  const zp = profile.zonePriorities || {}
  const eyeWant = union((zp.eyes || []).map(k => EYE_WANT[k])).length ? union((zp.eyes || []).map(k => EYE_WANT[k])) : PEPTIDES
  const eyePeptide = plan.perioral ? null : await pick(['eye care'], { ...gentle, want: eyeWant, wantRequired: true, unique: true, reject: eyeReject })
    || (eyeWant !== PEPTIDES && await pick(['eye care'], { ...gentle, want: PEPTIDES, wantRequired: true, unique: true, reject: eyeReject }))
    || await pick(['eye care'], { ...gentle, unique: true, reject: eyeReject })
  const eyeTip = withTip(milia ? { tip: MILIA_TIP } : {}, (zp.eyes || []).map(k => EYE_TIP[k]).find(Boolean))
  const lipSpf = plan.perioral ? null : await pick(['lip care'], { want: ['zincoxide', 'titanium', 'chemicalspf'], wantRequired: true, unique: true })
  // Isotretinoin: lips are never optional (rulebook X1).
  const lipsStep = plan.isotretinoin ? { why: ISO_LIPS_WHY } : (zp.lips || []).includes('lips-dark') ? { why: LIPS_DARK_WHY } : OPTIONAL_STEP
  // Dry, peeling or cracked lips, or lines around them: the night balm is chosen for it and not optional.
  const lipWant = union((zp.lips || []).map(k => LIP_WANT[k]))
  const lipNight = plan.isotretinoin ? { why: ISO_LIPS_WHY } : lipWant.length ? withTip({}, (zp.lips || []).map(k => LIP_TIP[k]).find(Boolean)) : OPTIONAL_STEP
  const lipGlycolicOk = !plan.isotretinoin && !plan.sensitive && !plan.perioral && !(zp.lips || []).includes('angular-cheilitis')
  const lipBigTip = lipGlycolicOk ? LIP_GLYCOLIC_TIP : LIP_PANTHENOL_TIP
  const lipsHealthy = !plan.isotretinoin && !plan.fragile && !plan.perioral && !(zp.lips || []).some(k => ['chapped-lips', 'lips-peeling', 'angular-cheilitis'].includes(k))
  // The neck: her actives and her sunscreen go down to it (Lita, 2026-11-09).
  const neck = zp.neck || []

  // A peel or a high-strength acid only for a skin used to actives (audit 2026-10-25:
  // a 30% AHA peel came up for a skin with "some" experience).
  const tooStrongAcid = p => /peel/i.test(p.name || '') || Number((p.name || '').match(/(\d+(?:[.,]\d+)?)\s?%/)?.[1]?.replace(',', '.') || 0) >= 15
  // Never a hidden retinoid in the exfoliant ("AHA + retinol"): it would add retinol on
  // acid nights (audit 2026-12-02). Nor an acid in the retinoid, for the same reason.
  const hasRetinoid = p => has(p, ['retinol']) || /retin(ol|al|oid)|bakuchiol/i.test(p.name || '')
  const exOpts = { wantRequired: true, unique: true, prefer: p => p.category === 'exfoliant', reject: plan.experience === 'used' && !plan.sensitive && !plan.deep ? hasRetinoid : p => hasRetinoid(p) || tooStrongAcid(p) }
  // v2: the acid the gauges chose; with no safe product for it, the acids the rules allowed before.
  const exfoliant = (await pick(['exfoliant', 'toner', 'serum'], { ...exOpts, want: exWant }))
    || (v2 && mix.acid ? await pick(['exfoliant', 'toner', 'serum'], { ...exOpts, want: exWantV1 }) : null)
  // Reactive conditions start with azelaic acid; a retinoid only after 4 calm weeks.
  const retinoidWant = { azelaic: ['azelaic'], gentle: ['bakuchiol', 'peptides'], retinol: ['retinol'] }[treatmentOf(plan)]
  // A low retinol: 0.1–0.2%, a starter or an emulsion (rules, section 3).
  const gentleStrength = p => /0[.,]0?[12]\s?%|0[.,]2|starter|0[.,]1|2\s?% emulsion|emulsion/i.test(p.name || '')
  // Her rung on the retinoid ladder chooses the product (Lita, 2026-11-10): a low
  // retinol, a gentle retinal, or a stronger one (0.2% or "intense" in its name).
  const isRetinal = p => /retinal/i.test(p.name || '')
  const strongRetinal = p => isRetinal(p) && /0[.,]2|intense/i.test(p.name || '')
  const RUNG_PREFER = [p => !isRetinal(p) && gentleStrength(p), p => isRetinal(p) && !strongRetinal(p), strongRetinal]
  const acidInside = p => has(p, ['glycolic', 'salicylic', 'lactic', 'mandelic'], 8)
  const retinoid = await pick(['serum', 'moisturizer'], { want: retinoidWant, wantRequired: true, unique: true, reject: retinoidWant[0] === 'azelaic' ? null : acidInside, prefer: retinoidWant[0] === 'retinol' ? RUNG_PREFER[Math.min(retinoidRung(plan), 2)] : null })
  // A strong step with no safe product: its nights become repair nights, so the
  // calendar never shows a night with nothing to do.
  plan.missing = [!exfoliant && 'exfoliation', !retinoid && 'retinoid'].filter(Boolean)
  // What the week holds decides when each active comes in (one every 2 weeks, rulebook R1).
  plan.vitc = !plan.perioral && !simple && (v2 ? ['vitc', 'amAzelaic'].includes(amPick) : amWant.includes('vitaminc'))
  const week = weekPattern(plan)
  const daysFor = night => week.map((n, i) => (n === night ? JS_DAY[i] : null)).filter(d => d !== null)
  const intro = introWeeks(plan)
  const nowWeek = weekOf(plan)

  // Vitamin C (v2: or morning azelaic acid) waits its turn: meanwhile the serum is a gentle one.
  const gentleAm = amWant.filter(x => x !== 'vitaminc' && x !== 'azelaic')
  const amWantNow = !plan.vitc || nowWeek >= (v2 ? intro.am : intro.vitc) ? amWant : gentleAm.length ? gentleAm : ['hyaluronic', 'niacinamide']
  // Perioral dermatitis: only cleanser, a light cream and SPF (rulebook M3).
  const amOpts = { ...gentle, noStrong: !amWantNow.includes('azelaic'), wantRequired: true, unique: true, also: v2 ? amWantV1 : [], reject: p => isThermal(p) || (plan.sensitive && pureVitC(p)) || (amWantNow.includes('azelaic') && (hasRetinoid(p) || has(p, ['glycolic', 'salicylic', 'lactic', 'mandelic'], 12))) }
  // v2: the serum the gauges chose; with no safe product for it, the goals' usual serums.
  const amSerum = plan.perioral || simple ? null : (await pick(['serum', 'toner'], { ...amOpts, want: amWantNow }))
    || (v2 ? await pick(['serum', 'toner'], { ...amOpts, noStrong: true, want: plan.vitc && nowWeek < intro.am ? ['hyaluronic', 'niacinamide'] : amWantV1 }) : null)
  const thermal = morningCleanse(profile) ? null : await pick(['toner'], { ...gentle, reject: p => !isThermal(p) })
  const morning = [
    morningCleanse(profile) ? stepFrom('cleanser', 'Cleanse', cleanser, { cats: ['cleanser'] }) : thermalStep(thermal),
    amSerum && stepFrom('serum', 'Serum', amSerum, { cats: ['serum', 'toner'] }, amWantNow),
    eyePeptide && stepFrom('eye', 'Eye care', eyePeptide, { cats: ['eye care'], ...OPTIONAL_STEP, ...eyeTip }, eyeWant),
    stepFrom('moisturizer', 'Moisturize', moisturizer, withTip({ cats: ['moisturizer'], ...creamExtra(plan) }, neck.includes('neck-dry') && NECK_DRY_TIP), moistWant),
    stepFrom('sunscreen', 'SPF 50', sunscreen, withTip(withTip({ cats: ['sunscreen'], ...spfExtra(profile) }, neck.length && NECK_SPF_TIP), neck.includes('neck-dark') && NECK_DARK_TIP), ['zincoxide', 'titanium', 'chemicalspf']),
    lipSpf && stepFrom('lips', 'Lips · SPF', lipSpf, { cats: ['lip care'], ...lipsStep }, ['zincoxide', 'titanium', 'chemicalspf']),
  ].filter(Boolean)

  // A serum first: a second cream on the same night isn't a repair step (audit 2).
  const repairOpts = { ...gentle, wantRequired: true, unique: true, prefer: p => p.category === 'serum' }
  const repair = simple ? null : (await pick(['serum', 'moisturizer'], { ...repairOpts, want: repairWant }))
    || (v2 ? await pick(['serum', 'moisturizer'], { ...repairOpts, want: repairWantV1 }) : null)
  // Eyes at night: no separate retinol eye cream. The face retinol goes around the
  // eyes too, so one product does it all (Lita, 2026-11-10); her eye cream every night.
  const eyesRetinolOk = retinoidWant[0] === 'retinol' && !plan.sensitive && !simple
  // Lips: a nourishing balm every night; a lip scrub and a lip mask once or twice a week.
  // Perioral dermatitis: nothing extra around the mouth.
  const lipBalm = plan.perioral ? null : await pick(['lip care'], { ...gentle, unique: true, want: lipWant, prefer: p => !/scrub|exfoli|gommage|mask|masque|sleeping/i.test(p.name || '') })
  const lipScrub = plan.perioral ? null : await pick(['lip care'], { unique: true, prefer: p => /scrub|exfoli|gommage/i.test(p.name || ''), strictOnly: false })
  const lipMask = plan.perioral ? null : await pick(['lip care'], { ...gentle, unique: true, prefer: p => /mask|masque|sleeping|overnight/i.test(p.name || '') })
  const isScrub = c => c && /scrub|exfoli|gommage/i.test(c.product.name || '')
  const isMask = c => c && /mask|masque|sleeping|overnight/i.test(c.product.name || '')

  // Lip scrub and lip mask on gentle nights only, never with retinol or acids, and
  // they move with the week when a short evening shifts it (audit 2026-12-02).
  // A reset night first, ideally not right after a strong night.
  const strongAt = i => ['retinoid', 'exfoliation'].includes(week[(i + 7) % 7])
  const gentleIdx = ['reset', 'repair'].flatMap(n => week.map((x, i) => (x === n ? i : null)).filter(i => i !== null))
  const calmIdx = [...gentleIdx.filter(i => !strongAt(i - 1) && !strongAt(i + 1)), ...gentleIdx]
  const scrubDay = calmIdx.length ? JS_DAY[calmIdx[0]] : null
  const maskDays = [...new Set(calmIdx.map(i => JS_DAY[i]))].filter(d => d !== scrubDay).slice(0, 2).sort()

  // Benzoyl peroxide in its turn, on repair and reset nights only.
  const spotNights = [...daysFor('repair'), ...daysFor('reset')].sort()
  const spotTreatment = spotProduct && nowWeek >= intro.benzoyl && spotNights.length ? spotProduct : null

  // v2 care (Lita, 2026-12-02): a product Skynkod may choose for an issue (an antifungal
  // wash for fungal acne), on gentle evenings; and the medicines to ask a doctor about.
  const careNights = [...daysFor('reset'), ...daysFor('repair')]
  const careProducts = []
  for (const c of care?.products || []) {
    if (simple || plan.perioral) continue
    const found = await pick(c.cats, { want: c.want, wantRequired: true, unique: true })
    if (found) careProducts.push(stepFrom(c.key, c.action, found, { days: careNights.slice(0, c.nights).sort(), night: c.key, cats: c.cats, tip: c.tip }, c.want))
  }
  const doctorSteps = (care?.doctor || []).map(doctorStep)
  const evening = [
    remover && stepFrom('remover', REMOVER_ACTION, remover, { cats: ['cleanser'] }),
    stepFrom('cleanser', 'Cleanse', cleanser, { cats: ['cleanser'] }),
    ...careProducts,
    ...doctorSteps,
    daysFor('exfoliation').length && exfoliant && stepFrom('exfoliant', 'Exfoliate', exfoliant, { days: daysFor('exfoliation'), night: 'exfoliation', cats: ['exfoliant', 'toner', 'serum'], ...(profile.skin_type === 'Combination' && exWant.includes('salicylic') ? { tip: ZONE_T_TIP } : {}) }, exWant),
    daysFor('retinoid').length && retinoid && stepFrom('treatment', retinoidWant[0] === 'azelaic' ? 'Azelaic acid' : retinoidWant[0] === 'retinol' ? (isRetinal(retinoid.product) ? 'Retinal' : 'Retinol') : 'Gentle treatment', retinoid, withTip({ days: daysFor('retinoid'), night: 'retinoid', cats: ['serum', 'moisturizer'] }, retinoidWant[0] === 'retinol' && retinoidAreasTip(eyesRetinolOk, lipsHealthy)), retinoidWant),
    daysFor('repair').length && repair && stepFrom('serum', 'Repair', repair, { days: daysFor('repair'), night: 'repair', cats: ['serum', 'moisturizer'] }, repairWant),
    eyePeptide && stepFrom('eye', 'Eye care', eyePeptide, { cats: ['eye care'], ...OPTIONAL_STEP, ...eyeTip }, eyeWant),
    // Only on repair and reset nights: never the same evening as an acid or a retinoid.
    // A real step, on the whole area where she breaks out (AAD; Lita, 2026-10-27).
    spotTreatment && spotNights.length && stepFrom('treatment', 'On your breakout areas', spotTreatment, { days: spotNights, cats: ['serum', 'exfoliant', 'moisturizer'], why: BENZOYL_WHY }, ['benzoyl']),
    stepFrom('moisturizer', 'Moisturize', moisturizer, { cats: ['moisturizer'], ...creamExtra(plan) }, moistWant),
    // No lip scrub on fragile lips (isotretinoin, a prescription cream) or in the simple routine.
    // Nor when the glycolic big tip shows: it replaces the scrub (Lita, 2026-11-11).
    // Nor on a sensitive skin (audit 2026-12-02).
    !plan.fragile && !plan.sensitive && !simple && scrubDay !== null && !(lipBalm && lipGlycolicOk) && isScrub(lipScrub) && stepFrom('lipscrub', 'Lip scrub', lipScrub, { days: [scrubDay], night: 'lip-scrub', cats: ['lip care'], ...OPTIONAL_STEP }),
    lipBalm && stepFrom('lips', 'Lips', lipBalm, withTip({ cats: ['lip care'], ...lipNight }, lipBigTip), lipWant),
    !simple && maskDays.length && isMask(lipMask) && stepFrom('lipmask', 'Lip mask', lipMask, { days: maskDays, night: 'lip-mask', cats: ['lip care'], ...OPTIONAL_STEP }),
  ].filter(Boolean)

  // v2: what a doctor can do (procedures), said on the step it belongs to.
  const TIP_AT = { serum: 'evening', treatment: 'evening', sunscreen: 'morning', moisturizer: 'morning', eye: 'morning' }
  for (const tip of care?.tips || []) {
    const list = TIP_AT[tip.step] === 'morning' ? morning : evening
    const i = list.findIndex(st => st && st.key === tip.step)
    if (i >= 0) list[i] = withTip(list[i], tip.text)
  }
  // Her own decisions about flagged steps: removed ones stay out, accepted ones
  // stop asking (the explanation stays).
  const decide = period => list => list
    .filter(st => !(plan.removed || []).includes(stepId(period, st)))
    .map(st => ((plan.accepted || []).includes(stepId(period, st)) ? { ...st, accepted: true } : st))
  // `flags`: what the plan must remember so Home, Koda and the calendar say the same thing.
  return { morning: decide('morning')(morning), evening: decide('evening')(evening), flags: { reactive: plan.reactive, fragile: plan.fragile, sensitive: plan.sensitive, pregnant: plan.pregnant, young: plan.young, deep: plan.deep, menopause: plan.menopause, ...planPrecautions(profile), inflamed: plan.inflamed, vitc: plan.vitc, missing: plan.missing, ...(v2 ? { hidden: plan.hidden } : {}), builtKey: rekodKey(plan) } }
}

// ---------- Changing one product ----------

export const stepId = (period, step) => `${period}:${step.key}:${step.night || ''}`

// "Keep it and patch test" or "Remove from my routine" on a flagged step.
export const decideStep = (plan, period, step, decision) => {
  const id = stepId(period, step)
  const key = decision === 'remove' ? 'removed' : 'accepted'
  return { ...plan, [key]: [...new Set([...(plan[key] || []), id])] }
}

// A 100% safe product for the same step: with the same active first, then any
// safe product of the same kind. null when the catalogue has none.
export const findSafeAlternative = async (userId, step) => {
  const profile = await loadProfile(userId)
  const cats = step.cats || [step.key === 'treatment' || step.key === 'exfoliant' ? 'serum' : step.key]
  const candidates = (await skincareByCategory(cats).catch(() => [])).filter(p => p.id !== step.product_id)
  const strong = ['exfoliant', 'treatment'].includes(step.key)
  const opts = { strictOnly: true, avoidHarsh: !strong, noStrong: !strong, reject: step.key === 'sunscreen' ? p => !sunscreenOk(p) : null }
  // The same job as the step's product first (Lita, 2026-12-01), then what contains its active with others.
  const [mine] = step.product_id ? await getProductsByIds([step.product_id]).catch(() => []) : []
  if (mine) {
    const job = sameJob(mine, candidates)
    if (job.kind !== 'basic') {
      const same = pickFrom(job.same, profile, opts)
      if (same) return { product: same, owned: false, issues: [] }
      const close = pickFrom(job.close, profile, opts)
      return close ? { product: close, owned: false, issues: [], note: CLOSE_NOTE[job.kind], label: CLOSE_LABEL[job.kind], params: { active: job.active } } : null
    }
  }
  const found = pickFrom(candidates, profile, { ...opts, want: step.want || [] }) || pickFrom(candidates, profile, opts)
  return found ? { product: found, owned: false, issues: [] } : null
}

// Up to `n` other 100% safe products for a step, with the same active: the
// best match first, and the gentlest one labelled (fewest irritating ingredients).
// A product's main active: the one in its name first ("Niacinamide 5%…"),
// else the first real active of the list (not a basic like glycerin).
const mainActiveOf = (product) => {
  const name = (product.name || '').toLowerCase()
  // The precise active wins over its family: Matrixyl, not "peptides" (Lita, 2026-12-01).
  const all = findIngredients(product).filter(f => f.pos <= 10 && f.entry.goodFor?.length && !BASICS.includes(f.entry.id))
  const found = all.some(f => SPECIFIC_PEPTIDES.includes(f.entry.id)) ? all.filter(f => f.entry.id !== 'peptides') : all
  const byName = found.filter(f => name.includes(f.entry.name.toLowerCase().split(' (')[0]))
  const byMatch = found.filter(f => (f.entry.match || []).some(m => name.includes(m)))
  return (byName[0] || byMatch[0] || found.sort((a, b) => a.pos - b.pos)[0])?.entry || null
}
const SPECIFIC_PEPTIDES = ['matrixyl', 'argireline', 'copperpeptides']
// "The same job" (Lita, 2026-12-01), for every product of every category: a replacement
// has the same main active at a similar dose (as high in the ingredient list, the same %
// on the label first); a sunscreen the same protection with the same kind of filters; a
// product with no real active (a plain cleanser or cream) the same kind of product.
// `same` are true equivalents, `close` contain it with other actives (said plainly).
const mineralOf = p => has(p, ['zincoxide', 'titanium'], 6)
const doseOf = p => (p?.name || '').match(/(\d+(?:[.,]\d+)?)\s?%/)?.[1] || null
export const sameJob = (mine, candidates) => {
  if (mine?.category === 'sunscreen') {
    const spf = spfOf(mine) || 0
    const same = candidates.filter(p => (spfOf(p) || 0) >= spf && mineralOf(p) === mineralOf(mine))
    const close = candidates.filter(p => !same.includes(p) && (spfOf(p) || 0) >= Math.min(spf || 30, 30))
    return { kind: 'sunscreen', active: null, spf, same, close }
  }
  const main = mine ? mainActiveOf(mine) : null
  if (!main) return { kind: 'basic', active: null, same: candidates, close: [] }
  const pos = findIngredients(mine).find(f => f.entry.id === main.id)?.pos ?? 5
  const maxPos = Math.max(5, pos + 2)
  const dose = doseOf(mine)
  const byDose = list => (dose ? [...list.filter(p => (p.name || '').includes(`${dose}%`)), ...list.filter(p => !(p.name || '').includes(`${dose}%`))] : list)
  // The label counts too: "10% Matrixyl" on the box is the same dose even when the
  // peptide itself sits low in the ingredient list (Lita, 2026-12-01).
  const named = p => { const n = (p.name || '').toLowerCase(); return n.includes(main.name.toLowerCase().split(' (')[0]) || (main.match || []).some(m => n.includes(m)) }
  const labelled = p => !!dose && (p.name || '').includes(`${dose}%`) && named(p) && has(p, [main.id])
  // Low-dose actives (ceramides, Thiamidol, HPR, resveratrol, copper peptides) sit far down every
  // list: when both labels name the active, that counts as the same job too (catalogue check, 2026-12-01).
  const bothNamed = p => named(mine) && named(p) && has(p, [main.id])
  const same = byDose(candidates.filter(p => has(p, [main.id], maxPos) || labelled(p) || bothNamed(p)))
  const close = candidates.filter(p => !same.includes(p) && has(p, [main.id], 15))
  return { kind: 'active', active: main.name.split(' (')[0], same, close }
}
// What a product's job is, to ask Koda for the same one on the web.
export const jobOf = (product) => {
  if (!product) return null
  if (product.category === 'sunscreen') return { kind: 'sunscreen', spf: spfOf(product) || null, mineral: mineralOf(product) }
  const main = mainActiveOf(product)
  return main ? { kind: 'active', active: main.name.split(' (')[0], dose: doseOf(product) } : null
}
// How a replacement is labelled, so she knows exactly what she's getting.
const SAME_LABEL = { active: 'Same active, similar dose', sunscreen: 'Same protection, same kind of filters' }
const CLOSE_LABEL = { active: 'Also contains {active}, with other actives', sunscreen: 'Same protection or more, with other filters' }
const CLOSE_NOTE = { active: 'Less concentrated than yours: a good fallback, not an exact match.', sunscreen: 'Different filters: the texture and finish may feel different.' }

export const optionsForStep = async (userId, step, n = 2) => {
  const profile = await loadProfile(userId)
  const cats = step.cats || [step.key === 'treatment' || step.key === 'exfoliant' ? 'serum' : step.key]
  const strong = ['exfoliant', 'treatment'].includes(step.key)
  const usable = p => p.id !== step.product_id && isSafeFor(p, profile) && (strong || (!harsh(p) && !isStrong(p))) && (step.key !== 'sunscreen' || sunscreenOk(p))
  const irritancy = p => findIngredients(p).reduce((a, f) => a + (f.entry.irritancy || 0), 0)
  const all = (await skincareByCategory(cats).catch(() => [])).filter(usable)
  const best = list => list.map(p => ({ p, score: productMatch(p, profile).score || 0 })).sort((a, b) => b.score - a.score || a.p.id - b.p.id).map(r => r.p)

  // A step with a product: the other options do the same job as it (Lita, 2026-12-01).
  const [mine] = step.product_id ? await getProductsByIds([step.product_id]).catch(() => []) : []
  if (mine) {
    const job = sameJob(mine, all)
    if (job.kind !== 'basic') {
      // The dose order of `same` comes first, then her skin's match.
      const same = job.same.slice(0, n)
      const close = same.length < n ? best(job.close).slice(0, n - same.length) : []
      const params = { active: job.active, spf: job.spf }
      if (!same.length && !close.length) return [{ none: true, kind: job.kind, active: job.active }]
      return [
        ...same.map(p => ({ product: p, kind: 'same', label: SAME_LABEL[job.kind], params })),
        ...close.map(p => ({ product: p, kind: 'close', label: CLOSE_LABEL[job.kind], params, note: CLOSE_NOTE[job.kind] })),
      ]
    }
  }

  const want = step.want || []
  const pool = all.filter(p => !want.length || has(p, want, 8))
  const ranked = pool.map(p => ({ p, score: productMatch(p, profile).score || 0, irr: irritancy(p) })).sort((a, b) => b.score - a.score || a.p.id - b.p.id)
  const picks = ranked.slice(0, n).map(r => r.p)
  const gentlest = [...ranked].sort((a, b) => a.irr - b.irr || b.score - a.score)[0]?.p
  if (gentlest && !picks.includes(gentlest)) { if (picks.length < n) picks.push(gentlest); else picks[n - 1] = gentlest }
  return picks.map((p, i) => ({ product: p, label: p === gentlest && picks.length > 1 ? 'The gentlest' : i === 0 ? 'Best match' : 'Also a good match' }))
}

// On a product page: if this product isn't 100% safe for her, a similar one
// that is (same kind, same main actives when possible). null when none exists.
export const safeAlternativeFor = async (userId, product) => {
  const profile = await loadProfile(userId)
  if (isSafeFor(product, profile)) return { safe: true, alternative: null }
  const strong = has(product, STRONG, 12)
  const related = ['serum', 'moisturizer', 'toner']
  const cats = related.includes(product.category) ? [product.category, ...related.filter(c => c !== product.category)] : [product.category]
  const opts = { strictOnly: true, avoidHarsh: !strong, noStrong: !strong, reject: product.category === 'sunscreen' ? p => !sunscreenOk(p) : null }
  // The same job (same active at a similar dose, or the same protection), the same kind
  // of product first, then a close kind; then what contains it with other actives, said so.
  let job = null
  for (const cat of cats) {
    const candidates = (await skincareByCategory([cat]).catch(() => [])).filter(p => p.id !== product.id)
    job = sameJob(product, candidates)
    const alt = pickFrom(job.same, profile, opts)
    if (alt) return { safe: false, alternative: alt, active: job.active, kind: job.kind, close: false }
  }
  for (const cat of cats) {
    const candidates = (await skincareByCategory([cat]).catch(() => [])).filter(p => p.id !== product.id)
    const j = sameJob(product, candidates)
    const alt = pickFrom(j.close, profile, opts)
    if (alt) return { safe: false, alternative: alt, active: j.active, kind: j.kind, close: true }
  }
  return { safe: false, alternative: null, active: job?.active || null, kind: job?.kind || null }
}

// "Probably not" because it targets another concern: a 100% safe product of the
// same kind for her main concern. null when the catalogue has none.
export const concernAlternativeFor = async (userId, product, concern, owned = []) => {
  const profile = await loadProfile(userId)
  // Never an acid, retinol or another strong active for dryness or sensitivity, even a gentle PHA.
  const gentle = !!GENTLE_CONCERNS[concern]
  const strong = has(product, STRONG, 12) && !gentle
  const candidates = (await skincareByCategory([product.category]).catch(() => [])).filter(p => p.id !== product.id)
  return pickFrom(candidates, profile, { strictOnly: true, avoidHarsh: !strong, noStrong: !strong, reject: p => (gentle && has(p, [...STRONG, 'pha'])) || !fitsConcern(p, { concern, profile, owned }) })
}

// The same step with another product (an alternative, or one the user chose).
export const stepWithProduct = async (userId, step, product) => {
  const profile = await loadProfile(userId)
  const choice = { product, owned: false, issues: isSafeFor(product, profile) ? [] : safetyIssues(product, profile) }
  const unsafe = !isSafeFor(product, profile) && !isAcceptable(product, profile)
  // custom: the user's own change, kept when the routine is rebuilt.
  const next = stepFrom(step.key, step.action, choice, { days: step.days, night: step.night, cats: step.cats, custom: true }, step.want || [])
  if (!unsafe) return next
  // Always the real reason, not only "not recommended" (Lita, 2026-12-01).
  const why = reasonsAgainst(product, profile)
  return { ...next, issues: [...(why.length ? why : [{ level: 'avoid', text: 'Not recommended for your skin', detail: 'You chose this product yourself: we advise against it for your skin.' }]), ...next.issues] }
}

// Why the engine advises against a product for her: no full ingredient list, her
// own answers (allergies, pregnancy, treatments), or an ingredient her skin reacts to.
const reasonsAgainst = (product, profile) => {
  if (!product?.ingredients_text) return [{ level: 'avoid', text: 'We don’t have its full ingredient list yet, so we can’t check it for your skin.', detail: '' }]
  const m = productMatch(product, profile || {})
  const all = [
    ...(m.avoid || []).map(a => ({ level: 'avoid', text: a.text, detail: a.detail || '' })),
    ...(m.triggers || []).filter(t => t.level === 'avoid').map(t => ({ level: 'avoid', text: t.text, detail: t.detail || '' })),
    ...(m.care || []).filter(c => c.safety).map(c => ({ level: 'avoid', text: c.text, detail: c.detail || '' })),
  ]
  return all.filter((r, i) => all.findIndex(x => x.text === r.text) === i)
}

// Saves a changed step into the user's current routine.
export const replaceRoutineStep = async (userId, period, index, step) => {
  const { data, error } = await supabase.from('routines').select('id, steps').eq('user_id', userId).eq('type', period).order('created_at', { ascending: false }).limit(1)
  if (error) throw error
  const steps = [...(data?.[0]?.steps || [])]
  steps[index] = step
  const res = await saveRoutine(userId, period, steps)
  if (!res.success) throw new Error(res.error)
  return steps
}

// A rebuilt routine keeps the products she chose herself. Her own product stays
// only while the step keeps the same active: when azelaic acid makes way for
// retinol, the step gets a retinol product (audit 3).
// Her own product is checked again against her profile today (audit 2026-12-02):
// pregnancy, a new allergy or treatment, or a strong active in a gentle step
// (a retinol cream next to the retinol nights) puts Rekod's safe product back.
const OWN_REPLACED_WHY = 'The product you chose no longer suits your skin with your latest answers, so Rekod put a safe one back. You can change it again.'
const strongStepKeys = ['exfoliant', 'treatment']
const keepOwnProducts = async (fresh = [], current = [], profile = null) => {
  const sameStep = (c, step) => c.custom && c.key === step.key && c.night === step.night && JSON.stringify(c.want || []) === JSON.stringify(step.want || [])
  const own = fresh.map(step => current.find(c => sameStep(c, step)) || null)
  const ids = own.filter(Boolean).map(c => c.product_id).filter(Boolean)
  // Not checkable right now (offline): kept as it was, checked at the next rebuild.
  const products = profile && ids.length ? await getProductsByIds(ids).catch(() => null) : null
  return fresh.map((step, i) => {
    const mine = own[i]
    if (!mine) return step
    const product = products?.find(p => p.id === mine.product_id)
    if (product) {
      const gentleStep = !strongStepKeys.includes(step.key) && step.night !== 'lip-scrub'
      if (reasonsAgainst(product, profile).length || (gentleStep && isStrong(product))) {
        return { ...step, ownReplaced: mine.product, why: OWN_REPLACED_WHY }
      }
      return { ...mine, days: step.days, issues: isSafeFor(product, profile) ? [] : safetyIssues(product, profile) }
    }
    return { ...mine, days: step.days }
  })
}

// Her saved morning and evening routines, the latest of each.
const currentRoutine = async (userId) => {
  const { data, error } = await supabase.from('routines').select('type, steps').eq('user_id', userId).order('created_at', { ascending: false })
  if (error) throw error
  return { morning: (data || []).find(r => r.type === 'morning')?.steps || [], evening: (data || []).find(r => r.type === 'evening')?.steps || [] }
}

// Rebuilds a member's routine with the latest rules and catalogue, keeping the
// products she chose herself. Saves only when something changed.
export const refreshRekodRoutine = async (userId, plan) => {
  // The web showcase (development only) shows its sample routine as it is.
  if (globalThis.__SKYNKOD_SHOWCASE) return currentRoutine(userId)
  const profile = await loadProfile(userId)
  const flags = { reactive: isReactive(profile), fragile: !!profile.fragile }
  const fresh = await buildRekodRoutine(userId, { ...plan, ...flags }, profile)
  // The plan remembers what the routine was built for (treatment, missing steps, week).
  const kept = { ...plan, ...flags, ...fresh.flags }
  // Every flag the calendar reads (Home, reminders) is saved when it changes.
  const KEYS = ['reactive', 'fragile', 'sensitive', 'pregnant', 'missing', 'builtKey', 'rosacea', 'eczema', 'perioral', 'retinolOk', 'cystic', 'deepStart', 'inflamed', 'vitc', 'hidden']
  if (JSON.stringify(KEYS.map(k => plan[k])) !== JSON.stringify(KEYS.map(k => kept[k]))) await saveRekodPlan(userId, kept)
  const saved = await currentRoutine(userId)
  const out = {}
  for (const type of ['morning', 'evening']) {
    const current = saved[type]
    const merged = await keepOwnProducts(fresh[type], current, profile)
    const sig = list => JSON.stringify(list.map(x => [x.key, x.product_id, x.days, (x.issues || []).length, !!x.why]))
    if (sig(merged) !== sig(current)) {
      const res = await saveRoutine(userId, type, merged)
      if (!res.success) throw new Error(res.error)
    }
    out[type] = merged
  }
  return out
}

// A change to her health answers (pregnancy, a new diagnosis, a treatment like
// isotretinoin) rebuilds her Rekod routine at once, Premium or not: safety
// never waits for her to open Rekod (audit 2, 2026-10-25). Returns true when rebuilt.
export const refreshIfRekod = async (userId) => {
  const plan = await getRekodPlan(userId).catch(() => null)
  if (!plan) return false
  await refreshRekodRoutine(userId, plan)
  return true
}

// The week as her saved routine has it (what Home and a frozen, non-Premium
// plan show): Monday first, from the evening steps' days and nights.
export const patternFromRoutine = (eveningSteps = []) => JS_DAY.map(day => {
  const tonight = eveningSteps.filter(s => !Array.isArray(s.days) || !s.days.length || s.days.includes(day)).map(s => s.night)
  return ['exfoliation', 'retinoid', 'repair'].find(n => tonight.includes(n)) || 'reset'
})

// Rekod v2: does she already own a retinoid or an exfoliating acid (My products, not "To buy")?
export const ownActives = async (userId) => {
  const mine = (await getMyProducts(userId)).filter(r => r.status !== 'to_buy' && r.product).map(r => r.product)
  return { ret: mine.some(p => has(p, ['retinol']) || /retin(ol|al)/i.test(p.name || '')), acid: mine.some(p => has(p, ['glycolic', 'salicylic', 'lactic', 'mandelic'], 12)) }
}

// ---------- Saving ----------

export const getRekodPlan = async (userId) => {
  const { data, error } = await supabase.from('rekod_plans').select('plan').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data?.plan || null
}

export const saveRekodPlan = async (userId, plan) => {
  const { error } = await supabase.from('rekod_plans').upsert({ user_id: userId, plan, updated_at: new Date().toISOString() })
  if (error) throw error
  require('./journey').syncSoon(userId)
}

// Joins Rekod: keeps the current routine in the archive, saves the new one.
export const startRekod = async (userId, answers, givenProfile) => {
  const profile = await loadProfile(userId).catch(error => { if (givenProfile) return givenProfile; throw error })
  const plan = {
    goal: answers.goals?.[0] || answers.goal,
    goals: answers.goals?.length ? answers.goals : [answers.goal],
    sensitive: !!answers.sensitive || isReactive(profile),
    sensitiveAnswer: !!answers.sensitive,
    reactive: isReactive(profile),
    experience: answers.experience,
    // Rekod v2 (Lita, 2026-12-02): the gauges, and her experience active by active.
    algo: 2,
    retExp: answers.retExp || null,
    acidExp: answers.acidExp || null,
    priority: null,
    // 'own': her products first when they suit her skin · 'new': suggestions only.
    productPref: answers.productPref || 'own',
    level: START[answers.experience] ?? 0,
    levelSince: 1,
    startedAt: new Date().toISOString(),
    checkins: [],
    extraReset: false,
    removed: answers.removed || [],
    accepted: answers.accepted || [],
    // Day 0 Dekod scan, to show progress and guide the weekly check-ins.
    baseline: answers.baseline || null,
  }
  // Her routine before Rekod, so she can go back to it at the end.
  // Not read (offline): stop here rather than keep an empty "before" that would erase it later (audit 2026-12-02).
  const { data: before, error: beforeError } = await supabase.from('routines').select('type, steps').eq('user_id', userId).order('created_at', { ascending: false })
  if (beforeError) throw beforeError
  plan.previous = { morning: (before || []).find(r => r.type === 'morning')?.steps || [], evening: (before || []).find(r => r.type === 'evening')?.steps || [] }
  const routine = await buildRekodRoutine(userId, plan, profile)
  for (const type of ['morning', 'evening']) {
    // The products she changed in the preview, before joining.
    routine[type] = await keepOwnProducts(routine[type], answers.chosen?.[type], profile)
    const res = await saveRoutine(userId, type, routine[type])
    if (!res.success) throw new Error(res.error)
  }
  Object.assign(plan, routine.flags)
  await saveRekodPlan(userId, plan)
  return { plan, routine }
}

// The programme is over (all its weeks done) and not yet in maintenance.
export const programmeFinished = (plan, now = new Date()) => !plan.maintenance && weekOf(plan, now) > planWeeks(plan)

// After the programme (Lita, 2026-10-23), mode:
//   'gentle' keep my results: the same products, fewer strong nights
//   'asis'   keep my routine exactly as it is
//   'simple' the essentials and one active two evenings a week
export const startMaintenance = async (userId, plan, profile, mode = 'gentle') => {
  const next = { ...plan, maintenance: true, maintenanceMode: mode, maintenanceSince: new Date().toISOString(), extraReset: false }
  const routine = await buildRekodRoutine(userId, next, profile)
  const current = await currentRoutine(userId)
  for (const type of ['morning', 'evening']) {
    routine[type] = await keepOwnProducts(routine[type], current[type], profile || await loadProfile(userId).catch(() => null))
    const res = await saveRoutine(userId, type, routine[type])
    if (!res.success) throw new Error(res.error)
  }
  Object.assign(next, routine.flags)
  await saveRekodPlan(userId, next)
  return { plan: next, routine }
}

// A purge being followed (purge-core.js): Rekod keeps its level meanwhile.
export const isPurgingNow = async userId => purgeRunning(await loadState(userId, 'purge_checks', {}).catch(() => ({})))

// How many of the last 7 evenings she ticked (not counting tonight), since her
// Rekod began. null when it can't be read: then nothing is held back.
export const eveningsDone = async (userId, plan, now = new Date()) => {
  const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const today = skinDay(now)
  const from = new Date(today); from.setDate(from.getDate() - 7)
  const start = new Date(plan.startedAt)
  const since = start > from ? start : from
  const { data, error } = await supabase.from('routine_completions').select('date').eq('user_id', userId).eq('routine_type', 'evening').gte('date', day(since)).lt('date', day(today))
  if (error) return null
  const done = new Set((data || []).map(r => r.date)).size
  // A Rekod younger than a week: the evenings she missed count, not the ones before it began.
  const evenings = Math.round((today - since) / 86400000)
  return evenings >= 7 ? done : done + (7 - evenings)
}

// After a weekly check-in: new level, new evening days.
// v1 plans move to v2 here, once, with a gentle sentence (`refined`). `mid`: the halfway answers.
export const recordCheckIn = async (userId, plan, answer, profile, mid = null) => {
  const moved = isV2(plan) ? plan : { ...plan, algo: 2, refined: true, priority: null }
  const regular = mid ? await regularityOf(userId, plan).then(r => r >= 0.6, () => true) : true
  const base = mid ? applyMidReview(moved, mid, regular) : moved
  const next = applyCheckIn(base, answer, new Date(), { hold: await isPurgingNow(userId), eveningsDone: answer === 'good' ? await eveningsDone(userId, plan) : null })
  const routine = await buildRekodRoutine(userId, next, profile)
  const saved = await currentRoutine(userId)
  const checkProfile = profile || await loadProfile(userId).catch(() => null)
  // The evening changes every week; the morning too when v2 starts or the halfway review moves the gauges.
  for (const type of moved !== plan || mid ? ['morning', 'evening'] : ['evening']) {
    routine[type] = await keepOwnProducts(routine[type], saved[type], checkProfile)
    const res = await saveRoutine(userId, type, routine[type])
    if (!res.success) throw new Error(res.error)
  }
  Object.assign(next, routine.flags)
  await saveRekodPlan(userId, next)
  return { plan: next, routine }
}

// Pause and resume (Lita, 2026-12-02): the routine keeps the essentials while paused.
export const pauseRekod = async (userId, plan) => {
  const next = pausePlan(plan)
  await saveRekodPlan(userId, next)
  const routine = await refreshRekodRoutine(userId, next)
  return { plan: next, routine }
}
export const resumeRekod = async (userId, plan) => {
  const next = resumePlan(plan)
  await saveRekodPlan(userId, next)
  const routine = await refreshRekodRoutine(userId, next)
  return { plan: next, routine }
}

// "A little" at the end: 4 more weeks at the same pace, then a new look.
export const extendRekod = async (userId, plan, weeks = 4) => {
  // Counted from this week, not the original end: opened weeks late she still gets 4 weeks (bug hunt 2026-12-01).
  const extra = plan.extraWeeks || 0
  const baseWeeks = planWeeks(plan) - extra
  const next = { ...plan, extraWeeks: Math.max(extra, weekOf(plan) - 1 - baseWeeks) + weeks, endAnswer: null }
  await saveRekodPlan(userId, next)
  return next
}

// "Back to my routine before Rekod": puts it back exactly as it was, then leaves.
export const restorePreviousRoutine = async (userId, plan) => {
  // No saved "before" (an old plan): nothing to put back, never an empty routine.
  if (!plan.previous) throw new Error('no_previous_routine')
  for (const type of ['morning', 'evening']) {
    const res = await saveRoutine(userId, type, plan.previous?.[type] || [])
    if (!res.success) throw new Error(res.error)
  }
  await leaveRekod(userId)
}

// How regular she was during the programme: share of days with a ticked routine.
export const regularityOf = async (userId, plan, now = new Date()) => {
  const since = new Date(plan.startedAt)
  const days = Math.max(1, Math.round((now - since) / 86400000))
  const { data, error } = await supabase.from('routine_completions').select('date').eq('user_id', userId).gte('date', since.toISOString().slice(0, 10))
  if (error) throw error
  return Math.min(1, new Set((data || []).map(r => r.date)).size / days)
}

// The advice at the end, from her answer to "Do you see a difference?".
export const endAdvice = (plan, answer, regularity) => {
  const gentleGoals = goalsOf(plan).every(g => g === 'calm' || g === 'hydration')
  if (answer === 'yes') return { choice: gentleGoals ? 'asis' : 'gentle', why: gentleGoals ? 'Your routine has no strong actives: you can keep it as it is for the long term.' : 'To keep your results, dermatologists advise going on with your actives, a little less often: without them, breakouts and spots tend to come back.' }
  // Something got worse (end quiz, Lita 2026-12-02): a dermatologist first, never more of the same.
  if (answer === 'worse') return { choice: 'newgoal', why: 'Something got worse during your programme. Show your skin to a dermatologist before going on: they can find the cause and adjust your care. Skynkod is not a doctor.' }
  if (answer === 'little') return { choice: 'extend', why: 'That’s normal: many skins need longer, especially for dark spots and fine lines (often 3 to 6 months). 4 more weeks at the same pace, then a new check.' }
  if (regularity < 0.6) return { choice: 'extend', why: `You did your routine on ${Math.round(regularity * 100)}% of the days. Actives need regular use: 4 more weeks, as regularly as you can, should make a difference.` }
  // Acne still there after 12 regular weeks (Lita, 2026-10-27): the food trial, offered once, never imposed
  // (dairy meta-analysis, Nutrients 2018; low-glycemic diet trial, Smith 2007).
  const food = goalsOf(plan).includes('clear') ? ' You could also try 6 to 8 weeks with less milk and fewer fast sugars, and note it in your journal: studies link them a little to acne, without proof they cause it.' : ''
  return { choice: 'newgoal', why: `You were regular, so your skin may need something else. Try a new goal or ask Koda; for breakouts or spots that won’t go, a dermatologist can help.${food}` }
}

export const leaveRekod = async (userId) => {
  const { error } = await supabase.from('rekod_plans').delete().eq('user_id', userId)
  if (error) throw error
}
