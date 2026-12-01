// Rekod v2, the gauges (Lita, 2026-12-02: design/algorithme-rekod-v2.md).
// The whole day is planned at once: the morning serum, the treatment nights, the
// acid nights, the repair nights and, for red spots, benzoyl peroxide. Each goal
// has a gauge; each active fills several gauges; a full gauge fills less and less,
// so the engine fills the empty ones: the morning completes the evening.
// Pure and deterministic (same plan, same answer): the safety rules in
// rekod-schedule.js still decide what is allowed, before and after this.

// How well each active is proven for each goal, 0 to 3 (rulebook A1–A4, T3, T6,
// F1–F2, C1–C2, P1–P5). To be reviewed by the dermatologist: change a number here
// and the whole engine follows.
export const EVIDENCE = {
  retinoid: { slot: 'treat', irr: 1.0, ev: { clear: 3, antiaging: 3, spots: 2, glow: 2, pores: 2 } },
  azelaic: { slot: 'treat', irr: 0.4, ev: { clear: 2, spots: 3, calm: 2, pores: 1, glow: 1 } },
  gentle: { slot: 'treat', irr: 0.1, ev: { antiaging: 1, glow: 1 } },
  bha: { slot: 'acid', irr: 0.8, ev: { clear: 2, pores: 3, glow: 1, spots: 1 } },
  aha: { slot: 'acid', irr: 0.8, ev: { glow: 3, spots: 2, antiaging: 1, pores: 1, clear: 1 } },
  vitc: { slot: 'am', irr: 0.2, ev: { glow: 3, spots: 2, antiaging: 2 } },
  niacinamide: { slot: 'am', irr: 0.05, ev: { pores: 2, spots: 2, calm: 2, clear: 1, glow: 1, antiaging: 1 } },
  amAzelaic: { slot: 'am', irr: 0.15, ev: { clear: 2, spots: 3, calm: 2, pores: 1, glow: 1 } },
  arbutin: { slot: 'am', irr: 0.05, ev: { spots: 2 } },
  hyaluronic: { slot: 'am', irr: 0, ev: { hydration: 3 } },
  peptides: { slot: 'am', irr: 0, ev: { antiaging: 1 } },
  centella: { slot: 'am', irr: 0, ev: { calm: 2, hydration: 1 } },
  rNiacinamide: { slot: 'repair', irr: 0, ev: { pores: 2, spots: 2, calm: 2, clear: 1, glow: 1, antiaging: 1 } },
  rTxa: { slot: 'repair', irr: 0, ev: { spots: 3 } },
  rPeptides: { slot: 'repair', irr: 0, ev: { antiaging: 1 } },
  rCeramides: { slot: 'repair', irr: 0, ev: { calm: 3, hydration: 3 } },
  rHyaluronic: { slot: 'repair', irr: 0, ev: { hydration: 3 } },
  benzoyl: { slot: 'bp', irr: 0.6, ev: { clear: 3 } },
}
// Sunscreen, every morning for everyone: part of the anti-ageing and dark spot gauges.
const SPF = { antiaging: 2, spots: 3 }
// What each choice looks for in a product (ingredient guide ids).
export const MIX_WANT = {
  vitc: ['vitaminc'], niacinamide: ['niacinamide'], amAzelaic: ['azelaic'], arbutin: ['arbutin'],
  hyaluronic: ['hyaluronic', 'polyglutamic'], peptides: ['peptides', 'matrixyl', 'argireline', 'copperpeptides'], centella: ['centella', 'panthenol'],
  rNiacinamide: ['niacinamide'], rTxa: ['txa'], rPeptides: ['peptides', 'matrixyl', 'argireline', 'copperpeptides'], rCeramides: ['ceramides', 'panthenol'], rHyaluronic: ['hyaluronic', 'polyglutamic'],
}

// The first goal counts most, but every goal is covered first.
export const ORDER_WEIGHTS = [1, 0.75, 0.55]
const COVERED = 2.5
// A Dekod point that is clearly visible on Day 0 makes its goal's gauge a little bigger.
const DEKOD_OF = { clear: 'blemishes', pores: 'blackheads', calm: 'redness', hydration: 'dryness', spots: 'spots', glow: 'radiance' }

// Ceilings per level (the same numbers as before v2): strong nights, acid nights, treatment nights.
export const LEVEL_CAPS = [
  { strong: 2, ex: 0, ret: 2 }, // beginner, weeks 1–2
  { strong: 3, ex: 1, ret: 2 },
  { strong: 4, ex: 1, ret: 3 },
  { strong: 4, ex: 2, ret: 4 }, // used to actives
]
const START = { none: 0, some: 1, used: 2 }
const TARGET = { none: 2, some: 2, used: 3 }
const GENTLE_GOALS = ['calm', 'hydration']

const goalsOf = plan => (plan.goals?.length ? plan.goals : [plan.goal]).filter(Boolean)
const scoreOfPoint = (points, key) => { const p = points?.[key]; return typeof p?.score === 'number' ? p.score : null }

// Her experience, active by active (Lita, 2026-12-02): a skin used to retinol but
// never to acids climbs slower on acids, and the other way round.
const expGap = (plan, own) => Math.max(0, (START[plan.experience] ?? 0) - (START[own || plan.experience] ?? 0))
export const capsAt = (plan, level) => {
  const at = l => LEVEL_CAPS[Math.max(0, Math.min(l, 3))]
  return { strong: at(level).strong, ret: at(level - expGap(plan, plan.retExp)).ret, ex: at(level - expGap(plan, plan.acidExp)).ex }
}

// What the safety rules allow this plan, for the whole programme.
const allowedOf = (plan) => {
  const goals = goalsOf(plan)
  const gentleOnly = goals.every(g => GENTLE_GOALS.includes(g))
  const treats = plan.young ? ['gentle'] : plan.pregnant || gentleOnly || (plan.rosacea && !plan.retinolOk) ? ['azelaic'] : ['retinoid', 'azelaic']
  const acids = plan.reactive || gentleOnly ? [] : plan.pregnant || plan.sensitive || plan.deep || plan.menopause || plan.photosensitive ? ['aha'] : ['bha', 'aha']
  return { treats, acids, ams: ['vitc', 'niacinamide', 'amAzelaic', 'arbutin', 'hyaluronic', 'peptides', 'centella'], repairs: ['rNiacinamide', 'rTxa', 'rPeptides', 'rCeramides', 'rHyaluronic'] }
}

// Her goals in order, then the issues she ticked that aren't goals (rekod-care.js), a little.
const weightsOf = (plan) => {
  const goals = goalsOf(plan)
  const hidden = Object.entries(plan.hidden || {}).filter(([g]) => !goals.includes(g))
  return Object.fromEntries([...goals.map((g, i) => {
    const seen = scoreOfPoint(plan.baseline?.points, DEKOD_OF[g])
    const severe = seen != null && seen >= 6 ? 1.3 : 1
    const boost = (plan.boost || []).includes(g) ? 1.5 : 1
    return [g, (ORDER_WEIGHTS[i] ?? 0.5) * severe * boost]
  }), ...hidden])
}

const exposure = (slot, nights) => (slot === 'am' ? 1 : slot === 'treat' ? Math.min(1, nights / 3) : slot === 'acid' ? Math.min(1, nights / 2) : slot === 'repair' ? Math.min(1, nights / 2) : slot === 'bp' ? Math.min(1, nights / 2) : 0)

// How full each gauge is: strong proof counts much more than weak proof (3 → 3, 2 → 1.3, 1 → 0.3).
export const gauges = (parts, goals) => {
  const cov = Object.fromEntries(goals.map(g => [g, ((SPF[g] || 0) ** 2 / 3) * 0.5]))
  for (const part of parts) {
    const a = EVIDENCE[part.id]
    for (const g of goals) cov[g] += ((a.ev[g] || 0) ** 2 / 3) * exposure(a.slot, part.nights)
  }
  return cov
}
const irritationOf = parts => parts.reduce((a, p) => a + EVIDENCE[p.id].irr * (EVIDENCE[p.id].slot === 'am' ? 3 : p.nights), 0)
const scoreParts = (parts, weights, sensitive) => {
  const cov = gauges(parts, Object.keys(weights))
  let s = 0
  for (const [g, w] of Object.entries(weights)) s += w * (1 - Math.exp(-cov[g] / COVERED)) * 10 + (cov[g] >= COVERED ? 4 : 0)
  return s - irritationOf(parts) * (sensitive ? 0.5 : 0.2)
}

const near = (a, b) => (a - b + 7) % 7 === 1 || (b - a + 7) % 7 === 1
const fits = {}
// Can these nights sit in a week? (No acid next to a strong night; a sensitive skin never two strong nights in a row.)
export const weekFits = (ex, ret, sensitive) => {
  const key = `${ex}|${ret}|${sensitive ? 1 : 0}`
  if (key in fits) return fits[key]
  const n = ex + ret
  const combos = []
  const pick = (s, c) => { if (c.length === n) { combos.push([...c]); return } for (let i = s; i < 7; i += 1) { c.push(i); pick(i + 1, c); c.pop() } }
  pick(0, [])
  fits[key] = n <= 7 && combos.some(slots => {
    const splits = []
    const ch = (s, c) => { if (c.length === ex) { splits.push([...c]); return } for (let i = s; i < slots.length; i += 1) { c.push(slots[i]); ch(i + 1, c); c.pop() } }
    ch(0, [])
    return splits.some(exN => {
      const retN = slots.filter(d => !exN.includes(d))
      return exN.every(e => slots.every(o => o === e || !near(e, o))) && (!sensitive || retN.every(r => retN.every(o => o === r || !near(r, o))))
    })
  })
  return fits[key]
}

const partsOf = (f, tn, an) => {
  const gentleNights = 7 - tn - an
  return [
    f.treat && tn && { id: f.treat, nights: tn },
    f.acid && an && { id: f.acid, nights: an },
    f.am && { id: f.am, nights: 7 },
    f.repair && { id: f.repair, nights: Math.max(0, gentleNights - 2) },
    f.bp && { id: 'benzoyl', nights: gentleNights },
  ].filter(Boolean)
}

// The best nights for these choices under a level's ceilings.
const bestCounts = (plan, f, level, weights) => {
  const caps = capsAt(plan, level)
  const maxStrong = Math.min(caps.strong, plan.sensitive ? 3 : 4)
  const maxEx = Math.min(caps.ex, plan.sensitive ? 1 : 2)
  let best = null
  for (let tn = 0; tn <= (f.treat ? caps.ret : 0); tn += 1) {
    if (tn === 1) continue // one treatment night a week does too little
    for (let an = 0; an <= (f.acid ? maxEx : 0); an += 1) {
      if (tn + an > maxStrong || !weekFits(an, tn, plan.sensitive)) continue
      const parts = partsOf(f, tn, an)
      const score = scoreParts(parts, weights, plan.sensitive)
      const irr = irritationOf(parts)
      if (!best || score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && irr < best.irr)) best = { ret: tn, ex: an, score, irr }
    }
  }
  return best || { ret: 0, ex: 0, score: 0, irr: 0 }
}

const memo = new Map()
const keyOf = plan => JSON.stringify([goalsOf(plan), plan.experience, plan.retExp, plan.acidExp, !!plan.sensitive, !!plan.reactive, !!plan.pregnant, !!plan.young, !!plan.inflamed,
  !!plan.deep, !!plan.menopause, !!plan.photosensitive, !!plan.rosacea, !!plan.retinolOk, plan.boost || [], plan.hidden || {}, DEKOD_OF && Object.values(DEKOD_OF).map(k => scoreOfPoint(plan.baseline?.points, k))])

// The plan's choices for the whole programme, at her top level: which treatment,
// which acid, which morning serum, which repair serum, and the order they come in.
export const planMix = (plan) => {
  const key = keyOf(plan)
  if (memo.has(key)) return memo.get(key)
  const allowed = allowedOf(plan)
  const weights = weightsOf(plan)
  const goals = Object.keys(weights)
  const target = TARGET[plan.experience] ?? 2
  const sensitive = !!plan.sensitive
  const maxActives = sensitive ? 2 : 3
  let best = null
  for (const treat of [null, ...allowed.treats]) for (const acid of [null, ...allowed.acids])
    for (const am of allowed.ams) for (const repair of allowed.repairs) {
      // Azelaic acid once a day; benzoyl peroxide always with red spots (AAD, the strongest advice).
      if (am === 'amAzelaic' && treat === 'azelaic') continue
      const bp = !!plan.inflamed
      const actives = (treat && treat !== 'gentle' ? 1 : 0) + (acid ? 1 : 0) + (bp ? 1 : 0) + (am === 'amAzelaic' ? 1 : 0)
      if (actives > maxActives) continue
      const f = { treat, acid, am, repair, bp }
      const c = bestCounts(plan, f, target, weights)
      if ((treat && !c.ret) || (acid && !c.ex)) continue
      if (!best || c.score > best.score + 1e-9 || (Math.abs(c.score - best.score) < 1e-9 && c.irr < best.irr)) best = { ...f, score: c.score, irr: c.irr, ret: c.ret, ex: c.ex }
    }
  const mix = { ...best, order: introOrderOf(plan, best, weights) }
  memo.set(key, mix)
  return mix
}

// Which strong active comes first: the best proven for her first goal, then
// whichever fills the emptiest gauges most; one every 2 weeks (rulebook R1).
// A beginner can't start with an acid (no acid nights in her first level).
const introOrderOf = (plan, f, weights) => {
  const full = partsOf(f, f.ret, f.ex)
  const strongIds = ['retinoid', 'azelaic', 'gentle', 'bha', 'aha', 'benzoyl', 'vitc', 'amAzelaic']
  let current = full.filter(x => !strongIds.includes(x.id))
  let left = full.filter(x => strongIds.includes(x.id))
  const startCaps = capsAt(plan, START[plan.experience] ?? 0)
  const order = []
  const take = (x) => { order.push(x.id); current = [...current, x]; left = left.filter(y => y !== x) }
  const gain = x => scoreParts([...current, x], weights, plan.sensitive)
  const g1 = Object.keys(weights)[0]
  const firstOk = left.filter(x => !(EVIDENCE[x.id].slot === 'acid' && !startCaps.ex))
  const top = Math.max(0, ...firstOk.map(x => EVIDENCE[x.id].ev[g1] || 0))
  if (top > 0) take(firstOk.filter(x => (EVIDENCE[x.id].ev[g1] || 0) === top).sort((a, b) => gain(b) - gain(a))[0])
  while (left.length) take([...left].sort((a, b) => gain(b) - gain(a))[0])
  return order.map(id => ({ retinoid: 'treatment', azelaic: 'treatment', gentle: 'treatment', bha: 'exfoliation', aha: 'exfoliation', benzoyl: 'benzoyl', vitc: 'am', amAzelaic: 'am' }[id]))
}

// The nights at her current level, with the plan's choices kept (no product change between levels).
export const mixCounts = (plan, level) => {
  const f = planMix(plan)
  const c = bestCounts(plan, f, level, weightsOf(plan))
  return { ex: c.ex, ret: c.ret }
}

// The morning serum and repair serum the engine chose, as ingredient wishes.
// While azelaic acid is the treatment night, it isn't also the morning serum.
export const amChoice = (plan, azelaicNight = false) => {
  const f = planMix(plan)
  if (f.am !== 'amAzelaic' || !azelaicNight) return f.am
  const weights = weightsOf(plan)
  return allowedOf(plan).ams.filter(a => a !== 'amAzelaic')
    .map(a => ({ a, s: scoreParts(partsOf({ ...f, treat: 'azelaic', am: a }, f.ret || 2, f.ex), weights, plan.sensitive) }))
    .sort((x, y) => y.s - x.s)[0].a
}
// The acid family's ingredient wishes (gentle acids for a sensitive, deeper or menopausal skin, or with antibiotics).
export const acidWant = (plan) => {
  const f = planMix(plan)
  if (f.acid === 'bha') return ['salicylic']
  if (plan.pregnant) return ['mandelic', 'lactic', 'glycolic']
  if (plan.sensitive || plan.deep || plan.menopause || plan.photosensitive) return ['mandelic', 'pha', 'lactic']
  return ['glycolic', 'lactic', 'mandelic']
}
