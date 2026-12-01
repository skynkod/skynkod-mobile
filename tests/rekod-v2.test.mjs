import assert from 'node:assert/strict'
import { nightCounts, weekPattern, treatmentOf, planWeeks, introWeeks, applyMidReview, midReviewDue, rekodKey } from '../utils/rekod-schedule.js'
import { planMix, EVIDENCE } from '../utils/rekod-mix.js'
import { careFor, hiddenGauges, doctorStep } from '../utils/rekod-care.js'

// Rekod v2 (Lita, 2026-12-02): every combination of 1 to 3 goals, on many skins,
// levels and weeks. The safety rules of v1 must all still hold.
const GOALS = ['clear', 'antiaging', 'spots', 'glow', 'pores', 'calm', 'hydration']
const combos = []
for (let i = 0; i < 7; i++) {
  combos.push([GOALS[i]])
  for (let j = 0; j < 7; j++) if (j !== i) {
    combos.push([GOALS[i], GOALS[j]])
    for (let k = j + 1; k < 7; k++) if (k !== i) combos.push([GOALS[i], GOALS[j], GOALS[k]])
  }
}
const SKINS = {
  normal: {}, sensitive: { sensitive: true }, reactive: { sensitive: true, reactive: true }, pregnant: { pregnant: true },
  inflamed: { inflamed: true }, sensitiveInflamed: { sensitive: true, inflamed: true }, young: { young: true }, rosacea: { sensitive: true, reactive: true, rosacea: true },
  deep: { deep: true, deepStart: true }, perioral: { sensitive: true, reactive: true, perioral: true }, fragile: { sensitive: true, fragile: true },
}
const strong = n => n === 'retinoid' || n === 'exfoliation'
const near = (w, i) => [w[(i + 6) % 7], w[(i + 1) % 7]]
const ago = week => new Date(Date.now() - (week - 1) * 7 * 864e5 - 3600e3).toISOString()
let checked = 0
for (const goals of combos) for (const [skin, flags] of Object.entries(SKINS)) for (const experience of ['none', 'some', 'used']) for (const week of [1, 3, 5, 9]) {
  const level = Math.min(3, { none: 0, some: 1, used: 2 }[experience] + (week >= 5 ? 1 : 0))
  const plan = { algo: 2, goal: goals[0], goals, experience, level, levelSince: 1, startedAt: ago(week), checkins: [], ...flags }
  const tag = JSON.stringify({ goals, skin, experience, week })
  const c = nightCounts(plan)
  const w = weekPattern(plan)
  assert.equal(c.ex + c.ret + c.rep + c.reset, 7, tag)
  assert.ok(Object.values(c).every(v => v >= 0), tag)
  assert.equal(w.filter(n => n === 'exfoliation').length, c.ex, tag)
  assert.equal(w.filter(n => n === 'retinoid').length, c.ret, tag)
  assert.ok(c.ex + c.ret <= (plan.sensitive ? 3 : 4), `too many strong nights ${tag}`)
  assert.ok(c.ex <= (plan.sensitive ? 1 : 2), `too many acid nights ${tag}`)
  w.forEach((n, i) => {
    if (n === 'exfoliation') assert.ok(!near(w, i).some(strong), `acids next to a strong night ${tag} ${w}`)
    if (plan.sensitive && strong(n)) assert.ok(!near(w, i).some(strong), `two strong nights in a row on sensitive skin ${tag} ${w}`)
  })
  if (plan.pregnant) assert.notEqual(treatmentOf(plan), 'retinol', `retinol in pregnancy ${tag}`)
  if (plan.young) assert.notEqual(treatmentOf(plan), 'retinol', `retinol for a young skin without a retinol goal ${tag}`)
  if (plan.reactive) assert.equal(c.ex, 0, `acids on a reactive skin ${tag}`)
  if (plan.perioral) assert.deepEqual(c, { ex: 0, ret: 0, rep: 0, reset: 7 }, tag)
  if (plan.fragile) assert.equal(c.ex + c.ret, 0, `strong active on top of her treatment ${tag}`)
  if (plan.rosacea) assert.notEqual(treatmentOf(plan), 'retinol', `retinol with rosacea, no dermatologist OK ${tag}`)
  if (goals.every(g => g === 'calm' || g === 'hydration')) assert.equal(c.ex, 0, `acids on a gentle plan ${tag}`)
  if (goals.every(g => g === 'hydration')) assert.equal(c.ex + c.ret, 0, tag)
  // The gauges' own limits.
  const m = planMix(plan)
  assert.ok(!(m.am === 'amAzelaic' && m.treat === 'azelaic'), `azelaic acid twice a day ${tag}`)
  const actives = (m.treat && m.treat !== 'gentle' ? 1 : 0) + (m.acid ? 1 : 0) + (m.bp ? 1 : 0) + (m.am === 'amAzelaic' ? 1 : 0)
  assert.ok(actives <= (plan.sensitive ? 2 : 3), `too many strong actives ${tag}`)
  if (plan.pregnant) assert.ok(m.treat !== 'retinoid' && m.acid !== 'bha', `retinoid or salicylic acid in pregnancy ${tag}`)
  if (plan.sensitive || plan.deep) assert.notEqual(m.acid, 'bha', `salicylic acid on a sensitive or deeper skin ${tag}`)
  if (plan.inflamed) assert.ok(m.bp, `benzoyl peroxide missing with red spots ${tag}`)
  assert.ok(typeof rekodKey(plan) === 'string')
  checked++
}
console.log(`rekod v2: ${checked} programmes checked`)

// Her first goal's best-proven active comes first (when her level allows it).
const at = (goals, extra = {}) => ({ algo: 2, goals, goal: goals[0], experience: 'some', level: 1, levelSince: 1, startedAt: ago(1), checkins: [], ...extra })
assert.equal(Object.keys(introWeeks(at(['antiaging', 'pores'])))[0], 'treatment')
assert.equal(Object.keys(introWeeks(at(['pores', 'antiaging'])))[0], 'exfoliation')
// A beginner never starts with an acid.
assert.notEqual(Object.keys(introWeeks(at(['pores'], { experience: 'none', level: 0 })))[0], 'exfoliation')
// Anti-ageing keeps its retinoid; dark spots alone may use azelaic acid.
assert.equal(planMix(at(['antiaging'])).treat, 'retinoid')
assert.equal(treatmentOf(at(['antiaging'])), 'retinol')
// The gentle weeks add to the programme (Calm + Anti-ageing = 16 weeks); v1 plans don't change.
assert.equal(planWeeks(at(['calm', 'antiaging'])), 16)
assert.equal(planWeeks({ goals: ['calm', 'antiaging'], goal: 'calm' }), 12)
assert.equal(planWeeks(at(['calm'])), 4)
// A new treatment starts at 2 nights for 2 weeks (rulebook R2).
assert.ok(nightCounts(at(['antiaging'], { experience: 'used', level: 2 })).ret <= 2)

// Halfway review: "the same" while regular gives that goal more room; "worse" → a dermatologist.
const half = at(['antiaging', 'pores'], { startedAt: ago(7), checkins: [{ week: 6, answer: 'good', at: ago(2) }] })
assert.ok(midReviewDue(half))
assert.deepEqual(applyMidReview(half, { antiaging: 'better', pores: 'same' }).boost, ['pores'])
assert.equal(applyMidReview(half, { antiaging: 'worse', pores: 'same' }).midAdvice, 'derm')
assert.equal(applyMidReview(half, { antiaging: 'better', pores: 'same' }, false).midAdvice, 'regular')
assert.ok(!midReviewDue({ ...half, midDone: true }))

// Care for every issue (rekod-care.js): medicines are never products.
const fungal = careFor({ acne_types: ['Fungal'] })
assert.equal(fungal.doctor[0].med, 'Ketoconazole')
assert.equal(fungal.products[0].key, 'antifungal')
assert.ok(fungal.products[0].want.includes('sulfur'))
const step = doctorStep(fungal.doctor[0])
assert.equal(step.product_id, null)
assert.ok(step.doctor && step.optional)
assert.ok(/not a doctor/i.test(step.why))
// Already prescribed: her own treatment step is there, no "ask your doctor".
assert.equal(careFor({ acne_types: ['Fungal'], meds: ['ketoconazole'] }).doctor.length, 0)
// Seborrheic dermatitis and fungal acne: one ketoconazole step, one antifungal wash.
const both = careFor({ acne_types: ['Fungal'], skin_conditions: ['Seborrheic dermatitis'] })
assert.equal(both.doctor.filter(d => d.med === 'Ketoconazole').length, 1)
assert.equal(both.products.length, 1)
// Issues she ticked count a little in the gauges, never more than her goals.
assert.deepEqual(hiddenGauges({ skin_concerns: ['Oily'] }, ['antiaging']), { pores: 0.35 })
assert.deepEqual(hiddenGauges({ skin_concerns: ['Oily'] }, ['pores']), {})
// Every active in the evidence table is proven for at least one goal.
assert.ok(Object.values(EVIDENCE).every(a => Object.values(a.ev).some(v => v > 0)))
console.log('rekod v2: gauges, order, halfway review and care checked')
