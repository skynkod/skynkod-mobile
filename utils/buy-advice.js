import { productMatch, isUnsuitable, findIngredients } from './ingredients-guide'
import { keyActives, TREATS, CONCERNS } from './stop-advice'
import { activesOf } from './routine-checks'

// "Should I buy this?" (Lita, 2026-10-24): before she buys a product she saw
// on TikTok or in a shop, Skynkod answers from her skin AND what she already
// owns. The answer is free; the reason is Premium, except "not for your skin"
// (safety), which is always shown.

const ESSENTIALS = { cleanser: 'cleanser', moisturizer: 'moisturizer', sunscreen: 'sunscreen' }

// owned: the catalogue products she owns.
// { answer: 'yes' | 'probablyNot' | 'no' | 'yourCall', free, text, params, save, offTarget }
export const buyVerdict = ({ product, profile = null, owned = [] }) => {
  // No profile yet (still loading, or it failed): no verdict rather than one that skipped her safety checks (safety tests, 2026-11-30).
  if (!product || !profile) return null
  const match = profile ? productMatch(product, profile) : null
  if (match && isUnsuitable(match)) {
    const first = match.avoid[0] || match.triggered[0]
    return { answer: 'no', free: true, text: first.text }
  }
  // Something we couldn't check for her safety (pregnancy, an allergy, a prescription
  // medicine): never a "yes", and the reason is free (audit 2026-11-30).
  const unsure = match?.care.find(c => c.safety)
  if (unsure) return { answer: 'yourCall', free: true, text: unsure.text }
  // A medicine (Lita, 2026-12-01): never a plain "yes", only with her doctor or pharmacist.
  if (/^medicine_/.test(product.source || '')) return { answer: 'yourCall', free: true, text: product.source === 'medicine_rx' ? 'A prescription medicine: use it only as your doctor prescribed.' : 'A medicine sold without prescription: ask your pharmacist or doctor before you use it.' }
  // Without its full ingredient list we can't check it for her skin: never a "yes" (safety tests, 2026-11-30).
  if (match?.partial) return { answer: 'yourCall', free: true, text: 'We don’t have its full ingredient list yet, so we can’t check it for your skin.' }
  const others = owned.filter(p => p && p.id !== product.id)
  const sameKind = others.filter(p => p.category === product.category)
  // One exfoliant too many: she already owns two or more (bug hunt 2026-12-01).
  if (activesOf(product).exfoliant) {
    const exfoliating = others.filter(p => !['eye care', 'lip care'].includes(p.category) && activesOf(p).exfoliant)
    if (exfoliating.length >= 2) return { answer: 'probablyNot', free: true, save: true, text: 'You already have {n} exfoliating products: one more would be too much for your skin.', params: { n: exfoliating.length } }
  }

  // A gap: one of the three basics, or a treatment for her main concern.
  if (ESSENTIALS[product.category] && !sameKind.length) {
    return { answer: 'yes', free: false, text: 'You don’t have a {kind} yet: it fills a gap in your routine.', params: { kind: ESSENTIALS[product.category] } }
  }
  const mine = keyActives(product)
  const main = profile?.priority
  const targets = [...new Set(mine.flatMap(a => (a.goodFor || []).filter(g => CONCERNS.includes(g))))]
  if (TREATS.includes(product.category) && main && targets.includes(main)
    && !others.some(p => TREATS.includes(p.category) && findIngredients(p).some(f => f.pos <= 8 && (f.entry.goodFor || []).includes(main)))) {
    return { answer: 'yes', free: false, text: 'Nothing you own targets {concern} yet: it fills a gap.', params: { concern: main.toLowerCase() } }
  }

  // Already covered: same kind of product with the same key ingredient.
  for (const other of sameKind) {
    const shared = keyActives(other).find(a => mine.some(m => m.id === a.id))
    if (shared) return { answer: 'probablyNot', free: false, save: true, text: 'You already have {other} ({active}): it does the same job.', params: { other: other.name, active: shared.name.toLowerCase() } }
  }
  // It targets concerns she doesn't have.
  const hers = [...new Set([...(profile?.skin_concerns || []), profile?.priority, profile?.secondary].filter(Boolean))]
  if (TREATS.includes(product.category) && hers.length && targets.length && !targets.some(c => hers.includes(c))) {
    return { answer: 'probablyNot', free: false, save: true, offTarget: true, text: 'It mainly targets {targets}, which isn’t among your concerns.', params: { targets: targets.slice(0, 2).map(c => c.toLowerCase()).join(' and ') } }
  }
  return sameKind.length
    ? { answer: 'yourCall', free: false, text: 'It suits your skin, but you already have a {kind}: your routine covers this.', params: { kind: product.category } }
    : { answer: 'yourCall', free: false, text: 'It suits your skin and you have nothing like it. Buy it only if it answers something you want.' }
}

// Dryness and sensitivity are answered by hydrating and calming ingredients, not by
// the actives that give a product its job (Lita, 2026-11-06).
export const GENTLE_CONCERNS = {
  Dryness: ['hyaluronic', 'ceramides', 'panthenol', 'squalane'],
  Sensitivity: ['ceramides', 'panthenol', 'centella'],
}
const targetsConcern = (product, concern) => (GENTLE_CONCERNS[concern]
  ? findIngredients(product).some(f => f.pos <= 8 && GENTLE_CONCERNS[concern].includes(f.entry.id))
  : keyActives(product).some(a => (a.goodFor || []).includes(concern)))

// "Probably not" because it targets something else (Lita, 2026-11-03): the concern
// to suggest a product for, her main one. null when she already owns a product
// of this kind for it, or when she owns one that does the same job (save: nothing more).
export const concernToSuggest = ({ product, profile = null, owned = [] }) => {
  if (!buyVerdict({ product, profile, owned })?.offTarget) return null
  const concern = [profile?.priority, profile?.secondary, ...(profile?.skin_concerns || [])].find(c => CONCERNS.includes(c))
  if (!concern) return null
  return owned.some(p => p?.category === product.category && targetsConcern(p, concern)) ? null : concern
}

// A product worth suggesting for that concern: it targets it, she doesn't own it,
// and "Should I buy this?" wouldn't turn it down on its own page.
export const fitsConcern = (candidate, { concern, profile = null, owned = [] }) => targetsConcern(candidate, concern)
  && !owned.some(p => p?.id === candidate.id)
  && !['no', 'probablyNot'].includes(buyVerdict({ product: candidate, profile, owned })?.answer)
