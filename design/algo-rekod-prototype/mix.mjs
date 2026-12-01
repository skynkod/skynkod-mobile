// Prototype: Rekod "coverage" algorithm. The whole day is one plan: morning serum,
// morning cleanser, treatment nights, acid nights, repair nights, benzoyl on gentle nights.
// Each active covers goals (evidence 0-3); exposure grows with nights; diminishing
// returns make the engine cover every goal before stacking on one.

export const GOALS = ['clear', 'antiaging', 'spots', 'glow', 'pores', 'calm', 'hydration']

// Evidence per goal, 0-3 (rulebook sections 5: A1-A4, T3, T6, F1-F2, C1-C2, P1-P5).
export const ACTIVES = {
  // evening treatment nights
  retinoid: { slot: 'treat', irr: 1.0, ev: { clear: 3, antiaging: 3, spots: 2, glow: 2, pores: 2 } },
  azelaic: { slot: 'treat', irr: 0.4, ev: { clear: 2, spots: 3, calm: 2, pores: 1, glow: 1 } },
  gentle: { slot: 'treat', irr: 0.1, ev: { antiaging: 1, glow: 1 } }, // bakuchiol / peptides
  // evening acid nights
  bha: { slot: 'acid', irr: 0.8, ev: { clear: 2, pores: 3, glow: 1, spots: 1 } },
  aha: { slot: 'acid', irr: 0.8, ev: { glow: 3, spots: 2, antiaging: 1, pores: 1, clear: 1 } },
  pha: { slot: 'acid', irr: 0.4, ev: { glow: 2, spots: 1, hydration: 1 } },
  // morning serum, every day
  vitc: { slot: 'am', irr: 0.2, ev: { glow: 3, spots: 2, antiaging: 2 } },
  niacinamide: { slot: 'am', irr: 0.05, ev: { pores: 2, spots: 2, calm: 2, clear: 1, glow: 1, antiaging: 1 } },
  'am-azelaic': { slot: 'am', irr: 0.15, ev: { clear: 2, spots: 3, calm: 2, pores: 1, glow: 1 } },
  arbutin: { slot: 'am', irr: 0.05, ev: { spots: 2 } },
  hyaluronic: { slot: 'am', irr: 0, ev: { hydration: 3 } },
  peptides: { slot: 'am', irr: 0, ev: { antiaging: 1 } },
  centella: { slot: 'am', irr: 0, ev: { calm: 2, hydration: 1 } },
  // repair nights (gentle)
  'r-niacinamide': { slot: 'repair', irr: 0, ev: { pores: 2, spots: 2, calm: 2, clear: 1, glow: 1, antiaging: 1 } },
  'r-txa': { slot: 'repair', irr: 0, ev: { spots: 3 } },
  'r-peptides': { slot: 'repair', irr: 0, ev: { antiaging: 1 } },
  'r-ceramides': { slot: 'repair', irr: 0, ev: { calm: 3, hydration: 3 } },
  'r-hyaluronic': { slot: 'repair', irr: 0, ev: { hydration: 3 } },
  // only when red, inflamed spots
  benzoyl: { slot: 'bp', irr: 0.6, ev: { clear: 3 } },
  // morning cleanser with salicylic acid (oily or breakout-prone skin only)
  bhawash: { slot: 'wash', irr: 0.3, ev: { pores: 1, clear: 1 } },
}
// Sunscreen every morning, outside the search: it covers these goals for everyone.
const SPF = { antiaging: 2, spots: 3 }

const near = (a, b) => (a - b + 7) % 7 === 1 || (b - a + 7) % 7 === 1
// Same hard rules as the week builder: an acid night touches no strong night;
// a sensitive skin never has two strong nights in a row.
const feasible = (ex, ret, sensitive) => {
  const n = ex + ret
  if (n > 7) return false
  const combos = []
  const pick = (s, c) => { if (c.length === n) { combos.push([...c]); return } for (let i = s; i < 7; i += 1) { c.push(i); pick(i + 1, c); c.pop() } }
  pick(0, [])
  return combos.some(slots => {
    const splits = []
    const ch = (s, c) => { if (c.length === ex) { splits.push([...c]); return } for (let i = s; i < slots.length; i += 1) { c.push(slots[i]); ch(i + 1, c); c.pop() } }
    ch(0, [])
    return splits.some(exN => {
      const retN = slots.filter(d => !exN.includes(d))
      return exN.every(e => slots.every(o => o === e || !near(e, o))) && (!sensitive || retN.every(r => retN.every(o => o === r || !near(r, o))))
    })
  })
}

// Order weights: the first goal counts most, but every goal is covered first.
export const WEIGHTS = [1, 0.75, 0.55]
const COVERED = 2.5 // coverage that counts as "this goal is really treated"

const exposure = (slot, nights) => (slot === 'am' ? 1 : slot === 'wash' ? 0.5 : slot === 'treat' ? Math.min(1, nights / 3) : slot === 'acid' ? Math.min(1, nights / 2) : slot === 'repair' ? Math.min(1, nights / 2) : slot === 'bp' ? (nights >= 2 ? 1 : nights / 2) : 0)

export const coverage = (mix, goals) => {
  const cov = Object.fromEntries(goals.map(g => [g, ((SPF[g] || 0) ** 2 / 3) * 0.5]))
  for (const part of mix.parts) {
    const a = ACTIVES[part.id]
    for (const g of goals) cov[g] += ((a.ev[g] || 0) ** 2 / 3) * exposure(a.slot, part.nights)
  }
  return cov
}

export const scoreMix = (mix, goals, sensitive) => {
  const cov = coverage(mix, goals)
  let s = 0
  goals.forEach((g, i) => {
    const value = 1 - Math.exp(-cov[g] / COVERED)
    s += WEIGHTS[i] * value * 10 + (cov[g] >= COVERED ? 4 : 0)
  })
  const irr = mix.parts.reduce((a, p) => a + ACTIVES[p.id].irr * (ACTIVES[p.id].slot === 'am' || ACTIVES[p.id].slot === 'wash' ? 3 : p.nights), 0)
  return { score: s - irr * (sensitive ? 0.5 : 0.2), cov, irr }
}

// Ceilings: safety (profile) and level (progression). Same numbers as today's rules.
export const LEVEL_CAPS = [
  { strong: 2, ex: 0, ret: 2 }, // beginner weeks 1-2
  { strong: 3, ex: 1, ret: 2 },
  { strong: 4, ex: 1, ret: 3 },
  { strong: 4, ex: 2, ret: 4 },
]

export const bestMix = (goals, p = {}) => {
  const lvl = LEVEL_CAPS[Math.min(p.level ?? 2, 3)]
  const gentleOnly = goals.every(g => g === 'calm' || g === 'hydration') || p.calmPhase
  let maxStrong = Math.min(lvl.strong, p.sensitive ? 3 : 4)
  let maxEx = Math.min(lvl.ex, p.sensitive ? 1 : 2)
  if (p.reactive || gentleOnly) maxEx = 0
  const maxRet = gentleOnly && !p.calmTreat ? 0 : lvl.ret
  const treats = ['none', ...(p.pregnant || p.reactive || p.calmTreat ? ['azelaic'] : p.young ? ['azelaic', 'gentle'] : ['retinoid', 'azelaic'])]
  const acids = ['none', ...(maxEx ? (p.sensitive ? ['pha', 'aha'] : p.pregnant ? ['aha', 'pha'] : ['bha', 'aha', 'pha']) : [])]
  const ams = ['vitc', 'niacinamide', 'am-azelaic', 'arbutin', 'hyaluronic', 'peptides', 'centella']
  const repairs = ['r-niacinamide', 'r-txa', 'r-peptides', 'r-ceramides', 'r-hyaluronic']
  const strongActives = p.sensitive ? 2 : 3
  let best = null
  for (const treat of treats) for (let tn = treat === 'none' ? 0 : 2; tn <= (treat === 'none' ? 0 : maxRet); tn += 1)
    for (const acid of acids) for (let an = acid === 'none' ? 0 : 1; an <= (acid === 'none' ? 0 : maxEx); an += 1) {
      if (tn + an > maxStrong || !feasible(an, tn, p.sensitive)) continue
      for (const am of ams) for (const rep of repairs) for (const bp of p.inflamed ? [0, 1] : [0]) for (const wash of p.oily && !p.sensitive ? [0, 1] : [0]) {
        if (am === 'am-azelaic' && treat === 'azelaic') continue
        const strongCount = (treat === 'retinoid' ? 1 : 0) + (acid !== 'none' ? 1 : 0) + bp + (am === 'am-azelaic' ? 1 : 0)
        if (strongCount > strongActives) continue
        const gentleNights = 7 - tn - an
        const parts = [
          treat !== 'none' && { id: treat, nights: tn },
          acid !== 'none' && { id: acid, nights: an },
          { id: am, nights: 7 },
          { id: rep, nights: Math.max(0, gentleNights - 2) },
          bp && { id: 'benzoyl', nights: gentleNights },
          wash && { id: 'bhawash', nights: 7 },
        ].filter(Boolean)
        const mix = { parts }
        const r = scoreMix(mix, goals, p.sensitive)
        if (!best || r.score > best.score + 1e-9 || (Math.abs(r.score - best.score) < 1e-9 && r.irr < best.irr)) best = { ...r, mix }
      }
    }
  return best
}

export const describe = (b) => b.mix.parts.map(x => (ACTIVES[x.id].slot === 'am' ? `matin:${x.id}` : ACTIVES[x.id].slot === 'wash' ? 'matin:nettoyant-BHA' : ACTIVES[x.id].slot === 'repair' ? `réparation:${x.id.slice(2)}` : `${x.id}×${x.nights}`)).join(' · ')

// Which active comes first: the one that adds the most to her goals (one new strong active every 2 weeks).
const STRONG_IDS = ['retinoid', 'azelaic', 'gentle', 'bha', 'aha', 'pha', 'benzoyl', 'vitc', 'am-azelaic', 'bhawash']
export const introOrder = (best, goals, sensitive) => {
  const parts = best.mix.parts
  let current = parts.filter(x => !STRONG_IDS.includes(x.id))
  let left = parts.filter(x => STRONG_IDS.includes(x.id))
  const order = []
  // First: the best-proven active for her first goal (ties: the biggest gain).
  const g1 = goals[0]
  const top = Math.max(...left.map(x => ACTIVES[x.id].ev[g1] || 0))
  if (top > 0) {
    const firsts = left.filter(x => (ACTIVES[x.id].ev[g1] || 0) === top)
    const f = firsts.map(x => ({ x, s: scoreMix({ parts: [...current, x] }, goals, sensitive).score })).sort((a, b) => b.s - a.s)[0].x
    order.push(f.id); current = [...current, f]; left = left.filter(x => x !== f)
  }
  while (left.length) {
    const gains = left.map(x => ({ x, s: scoreMix({ parts: [...current, x] }, goals, sensitive).score })).sort((a, b) => b.s - a.s)
    order.push(gains[0].x.id); current = [...current, gains[0].x]; left = left.filter(x => x !== gains[0].x)
  }
  return order
}
