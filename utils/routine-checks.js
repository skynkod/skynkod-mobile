// Routine-level safety: how often each product is used, and what clashes when
// products are used together. Steps carry `days` (0 = Sunday … 6 = Saturday);
// no `days` means every day.

import { findIngredients } from './ingredients-guide'
import { spfOf } from './sunscreen'

export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const daysOf = step => (Array.isArray(step?.days) && step.days.length ? step.days : EVERY_DAY)
export const usedOn = (step, day) => daysOf(step).includes(day)

// Nights to move a product to, in order of preference, never on a blocked night.
// Never empty days by mistake: an empty list means "every day" (bug hunt 2026-12-01).
const nightsFree = (blocked, preferred, want = 2) => preferred.filter(d => !blocked.includes(d)).slice(0, want)
// An acid never shares a night with a retinoid, nor comes the night after one (rulebook).
const ACID_PREFER = [2, 6, 0, 4, 3, 1, 5]
const RETINOID_PREFER = [1, 3, 5, 0, 2, 4, 6]
const afterNights = days => days.map(d => (d + 1) % 7)
const beforeNights = days => days.map(d => (d + 6) % 7)
export const todaySteps = (steps = [], date = new Date()) => steps.filter(s => usedOn(s, date.getDay()))

export const describeDays = (days) => {
  const d = Array.isArray(days) && days.length ? [...days].sort() : EVERY_DAY
  if (d.length === 7) return 'Every day'
  return d.map(i => DAY_LABELS[i]).join(', ')
}

// What a product does that matters for scheduling and clashes.
// Same rule as Rekod (audit 2026-10-28): an acid, vitamin C or benzoyl peroxide
// counts in the first 12 ingredients or when the label names it; a retinoid
// counts wherever it sits (it works at tiny doses). A trace at the end of a
// sunscreen is not an exfoliation.
export const activesOf = (product) => {
  const found = findIngredients(product)
  const ids = new Set(found.map(f => f.entry.id))
  const main = new Set(found.filter(f => f.pos <= 12).map(f => f.entry.id))
  const name = `${product?.name || ''}`.toLowerCase()
  const strongAcid = main.has('glycolic') || main.has('salicylic') || main.has('lactic') || main.has('mandelic') || /\b(aha|bha)\b|peel|exfoli|glycolic|salicylic/.test(name)
  return {
    retinoid: ids.has('retinol'),
    acid: strongAcid,
    exfoliant: strongAcid || product?.category === 'exfoliant' || main.has('scrub'),
    vitaminC: main.has('vitaminc') || /vitamin\s?c\b/.test(name),
    benzoyl: main.has('benzoyl') || /benzoyl/.test(name),
    // A face sunscreen, or a face product with an SPF on its label: never a lip balm,
    // and never just a trace of zinc oxide in a cream (audit 2026-11-30).
    spf: product?.category === 'sunscreen' || (!['lip care', 'eye care'].includes(product?.category) && (spfOf(product) || 0) >= 15),
  }
}

// A sensible starting schedule for strong products.
// `stepKey` and `others` (the routine's other slots) let the eye and lip steps
// rotate: eye retinoid 2–3 nights a week with peptides on the other nights,
// lip scrub and lip mask once or twice a week (Lita, 2026-10-24).
export const suggestedDays = (product, period, stepKey = null, others = []) => {
  const a = activesOf(product)
  if (stepKey === 'lipscrub') return [3]
  if (stepKey === 'lipmask') return [0, 4]
  if (stepKey === 'eye' && period === 'evening') {
    const otherEye = others.filter(o => o.key === 'eye' && o.product && o.product.id !== product?.id)
    const retinoidNights = [1, 3, 5]
    if (a.retinoid) return retinoidNights
    // Peptides on the nights without the eye retinoid.
    if (otherEye.some(o => activesOf(o.product).retinoid)) return EVERY_DAY.filter(d => !retinoidNights.includes(d))
    return EVERY_DAY
  }
  if (product?.category === 'mask') return [0]
  if (a.retinoid) return period === 'evening' ? [1, 3, 5] : EVERY_DAY
  if (a.exfoliant) {
    // Away from the routine's retinoid nights and the nights after them, and from her other acids.
    const mates = others.filter(o => o.product && o.product.id !== product?.id && faceOnly(o.product))
    const ret = mates.filter(o => activesOf(o.product).retinoid).flatMap(o => daysOf(o))
    const acids = mates.filter(o => activesOf(o.product).exfoliant && !activesOf(o.product).retinoid).flatMap(o => daysOf(o))
    const nights = nightsFree([...ret, ...afterNights(ret), ...acids], ACID_PREFER)
    if (nights.length) return nights
    // No free night left: rather the same night as another acid (the clash check then says so) than the night after a retinoid.
    const shared = nightsFree([...ret, ...afterNights(ret)], ACID_PREFER, 1)
    return shared.length ? shared : [2, 6]
  }
  return EVERY_DAY
}

// Eye and lip products sit on their own small area: they don't count as the
// face's strong actives in the clash checks.
const faceOnly = product => !['eye care', 'lip care'].includes(product?.category)

const overlap = (x, y) => daysOf(x).filter(d => daysOf(y).includes(d))

// Checks one routine (with the other period's routine for context).
// Returns [{ level: 'warning' | 'info', title, text, fix? }], where fix is
// { stepIndex, days } to apply with one tap.
// `priority`: her main concern. When two products clash, the one that works on
// it keeps its days and the other moves (Lita, 2026-10-25); otherwise both stay.
const worksOn = (product, concern) => !!concern && findIngredients(product).some(f => f.pos <= 12 && (f.entry.goodFor || []).includes(concern))

// A one-tap fix only when there are real nights to move to.
const fixFor = (stepIndex, days) => (days.length ? { stepIndex, days } : undefined)

export const checkRoutine = ({ period, steps, productsById, otherSteps = [], otherProductsById = {}, priority = null }) => {
  const issues = []
  const items = steps
    .map((step, index) => ({ step, index, product: productsById[step.product_id] }))
    .filter(i => i.product)
    .map(i => ({ ...i, a: activesOf(i.product) }))

  const face = items.filter(i => faceOnly(i.product))
  const retinoids = face.filter(i => i.a.retinoid)
  const acids = face.filter(i => i.a.acid && !i.a.retinoid)
  const exfoliants = face.filter(i => i.a.exfoliant)

  // Retinol in the morning: sunlight breaks it down and skin gets more sensitive.
  if (period === 'morning') {
    // Eye creams with retinol too: sunlight breaks retinol down wherever it is.
    for (const r of items.filter(i => i.a.retinoid)) {
      issues.push({
        key: 'retinol-morning',
        stepIndex: r.index,
        level: 'warning',
        title: 'Retinol works best at night',
        text: `${r.product.name} contains retinol. Sunlight breaks it down and makes skin more sensitive, so move it to your night routine.`,
      })
    }
  }

  // Retinol and acids on the same night: too much irritation.
  for (const r of retinoids) {
    for (const c of acids) {
      const same = overlap(r.step, c.step)
      if (!same.length) continue
      // Usually the acid moves; if only the acid works on her main concern, the retinol moves.
      const acidLeads = worksOn(c.product, priority) && !worksOn(r.product, priority)
      const [keep, move] = acidLeads ? [c, r] : [r, c]
      const moveDays = daysOf(move.step).filter(d => !daysOf(keep.step).includes(d))
      issues.push({
        key: `retinol-acid-${r.product.id}`,
        stepIndex: move.index,
        level: 'warning',
        title: 'Retinol and acids on the same day',
        text: `Using ${r.product.name} and ${c.product.name} together (${describeDays(same)}) can irritate your skin. Alternate them instead.`
          + (worksOn(keep.product, priority) && !worksOn(move.product, priority) ? ` ${keep.product.name} works on your main concern, so it keeps its days.` : ''),
        fix: (() => {
          const away = moveDays.length ? moveDays
            : move === c ? nightsFree([...daysOf(keep.step), ...afterNights(daysOf(keep.step))], ACID_PREFER)
            : nightsFree([...daysOf(keep.step), ...beforeNights(daysOf(keep.step))], RETINOID_PREFER, 3)
          // The other one takes every night: give it its usual nights first (bug hunt 2026-12-01).
          return away.length ? fixFor(move.index, away) : fixFor(keep.index, keep === r ? [1, 3, 5] : [2, 6])
        })(),
      })
    }
  }

  // Exfoliating every day, or several exfoliants the same day.
  for (const e of exfoliants) {
    if (daysOf(e.step).length > 3 && !e.a.retinoid) {
      issues.push({
        key: 'exfoliating-often',
        stepIndex: e.index,
        level: 'warning',
        title: 'Exfoliating too often',
        text: `${e.product.name} exfoliates. Most skin does best with it 2–3 times a week.`,
        fix: fixFor(e.index, (() => {
          const ret = retinoids.filter(r => r !== e).flatMap(r => daysOf(r.step))
          return nightsFree([...ret, ...afterNights(ret)], ACID_PREFER)
        })()),
      })
    }
  }
  for (let i = 0; i < exfoliants.length; i++) {
    for (let j = i + 1; j < exfoliants.length; j++) {
      const same = overlap(exfoliants[i].step, exfoliants[j].step)
      if (same.length) {
        const firstMoves = worksOn(exfoliants[j].product, priority) && !worksOn(exfoliants[i].product, priority)
        const [keep, move] = firstMoves ? [exfoliants[j], exfoliants[i]] : [exfoliants[i], exfoliants[j]]
        issues.push({
          key: `two-exfoliants-${exfoliants[i].product.id}`,
          stepIndex: move.index,
          level: 'warning',
          title: 'Two exfoliants on the same day',
          text: `${exfoliants[i].product.name} and ${exfoliants[j].product.name} both exfoliate (${describeDays(same)}). Use them on different days.`
            + (worksOn(keep.product, priority) && !worksOn(move.product, priority) ? ` ${keep.product.name} works on your main concern, so it keeps its days.` : ''),
          fix: fixFor(move.index, (() => {
            const left = daysOf(move.step).filter(d => !daysOf(keep.step).includes(d))
            const ret = retinoids.flatMap(r => daysOf(r.step))
            return left.length ? left : nightsFree([...daysOf(keep.step), ...ret, ...afterNights(ret)], ACID_PREFER)
          })()),
        })
      }
    }
  }

  // Two retinoids the same day, or a retinoid with benzoyl peroxide (rulebook R7):
  // too irritating, and benzoyl peroxide breaks tretinoin down (audit 2026-11-30).
  for (let i = 0; i < retinoids.length; i++) {
    for (let j = i + 1; j < retinoids.length; j++) {
      const same = overlap(retinoids[i].step, retinoids[j].step)
      if (!same.length) continue
      issues.push({
        key: `two-retinoids-${retinoids[i].product.id}`,
        stepIndex: retinoids[j].index,
        level: 'warning',
        title: 'Two retinoids on the same day',
        text: `${retinoids[i].product.name} and ${retinoids[j].product.name} both contain a retinoid (${describeDays(same)}). One is enough: use them on different nights.`,
        fix: fixFor(retinoids[j].index, (() => {
          const left = daysOf(retinoids[j].step).filter(d => !daysOf(retinoids[i].step).includes(d))
          return left.length ? left : nightsFree(daysOf(retinoids[i].step), RETINOID_PREFER)
        })()),
      })
    }
  }
  for (const r of retinoids) {
    for (const b of face.filter(i => i.a.benzoyl && i !== r)) {
      const same = overlap(r.step, b.step)
      if (!same.length || r.step === b.step) continue
      issues.push({
        key: `retinoid-benzoyl-${r.product.id}`,
        stepIndex: b.index,
        level: 'warning',
        title: 'Retinoid and benzoyl peroxide together',
        text: `Using ${r.product.name} and ${b.product.name} the same day (${describeDays(same)}) irritates, and benzoyl peroxide can break down tretinoin. Use benzoyl peroxide in the morning or on other nights.`,
        fix: fixFor(b.index, daysOf(b.step).filter(d => !daysOf(r.step).includes(d)).length ? daysOf(b.step).filter(d => !daysOf(r.step).includes(d)) : nightsFree(daysOf(r.step), ACID_PREFER)),
      })
    }
  }

  // Vitamin C with benzoyl peroxide: they cancel each other out.
  for (const v of items.filter(i => i.a.vitaminC)) {
    for (const b of items.filter(i => i.a.benzoyl)) {
      if (overlap(v.step, b.step).length) {
        issues.push({
          key: `vitc-benzoyl-${v.product.id}`,
          stepIndex: b.index,
          level: 'info',
          title: 'Vitamin C and benzoyl peroxide',
          text: `Benzoyl peroxide can deactivate vitamin C. Use ${v.product.name} in the morning and ${b.product.name} at night.`,
        })
      }
    }
  }

  // Retinol or acids at night need sunscreen in the morning.
  if (period === 'morning') {
    const hasSpf = items.some(i => i.a.spf)
    const otherItems = otherSteps.map(s => otherProductsById[s.product_id]).filter(Boolean).map(activesOf)
    if (!hasSpf && otherItems.some(a => a.retinoid || a.acid)) {
      issues.push({
        level: 'warning',
        title: 'Add sunscreen in the morning',
        text: 'Your night routine has retinol or acids, which make skin more sensitive to the sun. SPF every morning is a must.',
      })
    } else if (!hasSpf) {
      issues.push({ level: 'info', title: 'No sunscreen yet', text: 'SPF is the best anti-aging and anti-dark-spot step. Consider adding one to your morning routine.' })
    }
  }

  // Warnings the user said they're used to stay quiet for that product.
  return issues.filter(i => i.stepIndex === undefined || !(steps[i.stepIndex]?.acks || []).includes(i.key))
}
