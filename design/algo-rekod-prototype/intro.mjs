import { bestMix, describe, introOrder } from './mix.mjs'
for (const [goals, p] of [[['antiaging', 'pores'], {}], [['pores'], {}], [['glow'], {}], [['clear'], { inflamed: true }], [['clear', 'spots'], { inflamed: true }], [['spots', 'glow', 'antiaging'], {}], [['clear', 'pores', 'spots'], {}]]) {
  const b = bestMix(goals, { level: 3, ...p })
  console.log(goals.join('+'), JSON.stringify(p), '\n  ', describe(b), '\n   ordre :', introOrder(b, goals, p.sensitive).join(' → '))
}
