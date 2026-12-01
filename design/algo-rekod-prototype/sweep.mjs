import { bestMix, describe, GOALS } from './mix.mjs'
const combos = []
for (let i = 0; i < 7; i++) { combos.push([GOALS[i]]); for (let j = 0; j < 7; j++) if (j !== i) { combos.push([GOALS[i], GOALS[j]]); for (let k = 0; k < 7; k++) if (k !== i && k !== j) combos.push([GOALS[i], GOALS[j], GOALS[k]]) } }
const profiles = { normal: {}, sensible: { sensitive: true }, acne: { inflamed: true, oily: true }, enceinte: { pregnant: true }, reactive: { reactive: true, sensitive: true } }
let weak = [], n = 0, t0 = Date.now()
for (const [pn, p] of Object.entries(profiles)) for (const level of [1, 2, 3]) for (const goals of combos) {
  const b = bestMix(goals, { level, ...p }); n++
  for (const g of goals) if (b.cov[g] < 2.5 && level >= 2) weak.push(`${pn} L${level} ${goals.join('+')} → ${g} ${b.cov[g].toFixed(1)} | ${describe(b)}`)
}
console.log('hors grossesse :', weak.filter(w => !w.startsWith('enceinte')).length, weak.filter(w => !w.startsWith('enceinte')).slice(0,12).join('\n'))
console.log(`${n} programmes en ${Date.now() - t0} ms ; objectifs faibles : ${weak.length}`)
const byGoal = {}; weak.forEach(w => { const g = w.split('→ ')[1].split(' ')[0]; byGoal[g] = (byGoal[g] || 0) + 1 })
console.log(byGoal); console.log(weak.filter((_, i) => i % 15 === 0).slice(0, 25).join('\n'))
