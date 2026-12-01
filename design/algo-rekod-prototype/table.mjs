import { bestMix, describe, introOrder, GOALS } from './mix.mjs'
const ex = [[['antiaging'], {}], [['pores'], {}], [['glow'], {}], [['spots'], {}], [['clear'], { inflamed: true }], [['clear'], {}],
 [['antiaging', 'pores'], {}], [['pores', 'antiaging'], {}], [['clear', 'spots'], { inflamed: true }], [['antiaging', 'spots'], {}], [['glow', 'hydration'], {}],
 [['spots', 'glow', 'antiaging'], {}], [['clear', 'pores', 'spots'], {}], [['antiaging', 'spots', 'hydration'], {}], [['antiaging', 'pores'], { sensitive: true }], [['spots', 'antiaging'], { pregnant: true }]]
for (const [goals, p] of ex) { const b = bestMix(goals, { level: 3, ...p }); console.log(`${goals.join(' + ')} ${Object.keys(p).join(',')} | ${describe(b)} | ${introOrder(b, goals, p.sensitive).join(' → ')}`) }
// also typical level 2 ("some" experience target)
console.log('--- niveau 2')
for (const [goals, p] of ex.slice(6, 14)) { const b = bestMix(goals, { level: 2, ...p }); console.log(`${goals.join(' + ')} | ${describe(b)}`) }
