import { supabase, getUserProfile } from './supabase'
import { engineProfile } from './skin-quiz'
import { searchProducts, getMyProducts, addToMyProducts, getProductsByIds } from './catalog'
import { productMatch } from './ingredients-guide'
import { buyVerdict } from './buy-advice'
import { getEntriesBetween } from './journal-day'
import { getDekodResults } from './dekod'
import { getUserRoutines, saveRoutine } from './routines-service'
import { suggestedDays } from './routine-checks'
import { STEP_TYPES } from './routine-steps'
import { getRekodPlan } from './rekod'
import { isDiscreet } from './privacy'

// Koda's tools (Lita, 2026-12-01). Koda (on our server) asks for one; the app runs it here,
// with her own data and Skynkod's engine, and sends the result back. Every answer is
// small, plain data: never more than Koda needs.

const profileOf = async (userId) => {
  const row = await getUserProfile(userId).catch(() => null)
  return { row, profile: row ? engineProfile(row) : null }
}

// ---------- Memory: what she told Koda that matters for her skin later ----------
export const loadMemories = async (userId, healthOk) => {
  if (!userId) return null
  const { data } = await supabase.from('koda_memories').select('fact, kind').eq('user_id', userId).order('created_at', { ascending: false }).limit(40)
  const list = (data || []).filter(m => healthOk || m.kind !== 'health').map(m => m.fact)
  return list.length ? list : null
}
export const listMemories = async (userId) => {
  const { data, error } = await supabase.from('koda_memories').select('id, fact, kind, created_at').eq('user_id', userId).order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}
export const deleteMemory = async (id) => {
  const { error } = await supabase.from('koda_memories').delete().eq('id', id)
  if (error) throw error
}
export const deleteAllMemories = async (userId, kind = null) => {
  let request = supabase.from('koda_memories').delete().eq('user_id', userId)
  if (kind) request = request.eq('kind', kind)
  const { error } = await request
  if (error) throw error
}

// ---------- The tools ----------
const checkProduct = async (userId, { query }) => {
  const found = (await searchProducts(String(query || '')).catch(() => [])).slice(0, 3)
  if (!found.length) return { found: false, note: 'Not in Skynkod\'s catalogue yet.' }
  const { profile } = await profileOf(userId)
  const owned = ((await getMyProducts(userId).catch(() => [])) || []).map(r => r.product).filter(Boolean)
  return {
    found: true,
    products: found.map(p => {
      const m = productMatch(p, profile || {})
      const v = profile ? buyVerdict({ product: p, profile, owned }) : null
      return {
        product: `${p.brand} ${p.name}`,
        category: p.category,
        fullIngredientList: !!p.ingredients_text,
        verdict: v ? { answer: v.answer, reason: v.text, params: v.params || null } : null,
        match: { label: m.label, score: m.score },
        cautions: [...(m.avoid || []).map(a => a.text), ...(m.care || []).map(c => c.text)].slice(0, 4),
        goodPoints: (m.good || []).map(g => g.text).slice(0, 3),
        owned: owned.some(o => o.id === p.id),
      }
    }),
  }
}

const skinHistory = async (userId, { weeks }) => {
  const { row } = await profileOf(userId)
  if (!row?.consent_health_at) return { shared: false, note: 'She has not agreed to share her skin and health details: her journal is private.' }
  const w = Math.max(1, Math.min(12, Number(weeks) || 4))
  const since = new Date(Date.now() - w * 7 * 86400000)
  const entries = (await getEntriesBetween(userId, since, new Date(Date.now() + 86400000)).catch(() => [])) || []
  const dekod = ((await getDekodResults(userId, 6).catch(() => [])) || []).filter(d => new Date(d.created_at) >= since)
  return {
    weeks: w,
    journal: entries.slice(0, 84).map(e => ({
      date: String(e.date).slice(0, 10),
      mood: e.mood || null,
      skinState: e.skin_state || [],
      signs: e.skin_conditions || [],
      sleepHours: e.sleep_hours ?? null,
    })),
    dekod: dekod.map(d => ({
      date: String(d.created_at).slice(0, 10),
      points: Object.fromEntries(Object.entries(d.result?.points || {}).map(([k, v]) => [k, typeof v?.score === 'number' ? `${v.score}/10` : v?.level || null])),
    })),
  }
}

const remember = async (userId, { fact, kind }) => {
  if (await isDiscreet(userId)) return { saved: false, note: 'Discreet mode is on: nothing is remembered.' }
  if (kind === 'health') {
    const { row } = await profileOf(userId)
    if (!row?.consent_health_at) return { saved: false, note: 'No health consent: health facts are not saved.' }
  }
  const text = String(fact || '').trim().slice(0, 300)
  if (!text) return { saved: false }
  const { error } = await supabase.from('koda_memories').insert({ user_id: userId, fact: text, kind: ['preference', 'reaction', 'routine', 'health'].includes(kind) ? kind : 'preference' })
  return error ? { saved: false, note: 'Could not save right now.' } : { saved: true }
}

// The routine step a product goes into.
const KEY_FOR = { cleanser: 'cleanser', exfoliant: 'exfoliant', toner: 'toner', serum: 'serum', moisturizer: 'moisturizer', sunscreen: 'sunscreen', 'eye care': 'eye', 'lip care': 'lips', mask: 'mask' }

const proposeChange = async (userId, { action, product, period, reason }, proposals) => {
  const [p] = await searchProducts(String(product || '')).catch(() => [])
  if (!p) return { shown: false, note: 'This product is not in Skynkod\'s catalogue, so it can\'t be added from the chat. She can add it from her routine.' }
  if (/^medicine_/.test(p.source || '') && action !== 'remove') return { shown: false, note: 'This is a medicine: only her doctor decides it. If it\'s already prescribed to her, she can add it to her routine herself.' }
  proposals.push({ id: `${Date.now()}-${proposals.length}`, action: action === 'remove' ? 'remove' : 'add', period: period === 'morning' ? 'morning' : 'evening', reason: String(reason || '').slice(0, 200), product: { id: p.id, brand: p.brand, name: p.name, category: p.category } })
  return { shown: true, note: 'A card with a Confirm button is shown under your answer. Nothing changes until she taps it.' }
}

// Runs the tools Koda asked for; `proposals` collects the routine changes to show.
export const runKodaTools = async (userId, calls, proposals) => Promise.all(calls.map(async call => {
  try {
    const input = call.input || {}
    const result = call.name === 'check_product' ? await checkProduct(userId, input)
      : call.name === 'skin_history' ? await skinHistory(userId, input)
      : call.name === 'remember' ? await remember(userId, input)
      : call.name === 'propose_routine_change' ? await proposeChange(userId, input, proposals)
      : { error: 'unknown tool' }
    return { type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(result) }
  } catch (error) {
    return { type: 'tool_result', tool_use_id: call.id, content: 'This tool failed. Answer without it.', is_error: true }
  }
}))

// She taps Confirm under Koda's answer. A Rekod programme is changed from Rekod itself:
// { rekod: true } sends her there. Otherwise her routine changes now.
export const applyRoutineProposal = async (userId, proposal) => {
  if (await getRekodPlan(userId).catch(() => null)) return { rekod: true }
  const res = await getUserRoutines(userId)
  if (!res.success) throw new Error(res.error || 'routines')
  const steps = ((res.data || []).find(r => r.type === proposal.period)?.steps || []).slice()
  if (proposal.action === 'remove') {
    const left = steps.filter(s => s.product_id !== proposal.product.id)
    if (left.length === steps.length) return { notThere: true }
    const saved = await saveRoutine(userId, proposal.period, left)
    if (!saved.success) throw new Error(saved.error)
    return { done: true }
  }
  if (steps.some(s => s.product_id === proposal.product.id)) return { already: true }
  const [full] = await searchProducts(`${proposal.product.brand} ${proposal.product.name}`).catch(() => [])
  const product = full?.id === proposal.product.id ? full : proposal.product
  const key = KEY_FOR[product.category] || 'serum'
  // Her other products, so an acid never lands on or right after a retinol night.
  const theirs = Object.fromEntries(((await getProductsByIds(steps.map(s => s.product_id).filter(Boolean)).catch(() => [])) || []).map(x => [x.id, x]))
  const days = suggestedDays(product, proposal.period, key, steps.map(s => ({ key: s.key, product: theirs[s.product_id] || null, days: s.days })))
  steps.push({ key, action: STEP_TYPES[key]?.label || 'Serum', product: `${product.brand} ${product.name}`, product_id: product.id, days: days.length === 7 ? null : days })
  const saved = await saveRoutine(userId, proposal.period, steps)
  if (!saved.success) throw new Error(saved.error)
  await addToMyProducts(userId, product, 'owned').catch(() => {})
  return { done: true }
}
