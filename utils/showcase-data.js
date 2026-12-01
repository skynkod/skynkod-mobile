// Alex's sample data for the showcase (see showcase.js). Development only.
// The brand "Nuvé Skin" is invented: no real brand on the website's screens.
import { weekPattern, JS_DAY } from './rekod-schedule'

const ID = '00000000-0000-0000-0000-000000000000'
const DAY = 86400000
const ago = days => new Date(Date.now() - days * DAY).toISOString()
const dateAgo = days => ago(days).slice(0, 10)

// Rekod: clear and calm skin, week 3 of 12 (its calm start: azelaic acid nights).
const PLAN = {
  goal: 'clear', goals: ['clear', 'calm'], sensitive: false, reactive: false, experience: 'some', priority: null,
  productPref: 'own', level: 1, levelSince: 1, startedAt: ago(16), checkins: [{ week: 2, answer: 'good' }],
  extraReset: false, removed: [], accepted: [], baseline: null, missing: [], retinoidRung: 1,
}
const week = weekPattern(PLAN)
const daysFor = night => week.map((n, i) => (n === night ? JS_DAY[i] : null)).filter(d => d !== null)

const KEYS = {
  glycerin: { id: 'glycerin', name: 'Glycerin', what: 'A gentle, reliable humectant that keeps skin hydrated.' },
  niacinamide: { id: 'niacinamide', name: 'Niacinamide', what: 'Vitamin B3. Calms redness, evens tone, controls oil and strengthens the barrier.' },
  ceramides: { id: 'ceramides', name: 'Ceramides', what: 'Rebuild the skin barrier and hold moisture in.' },
  azelaic: { id: 'azelaic', name: 'Azelaic acid', what: 'Calms redness and breakouts, and fades the marks they leave.' },
  salicylic: { id: 'salicylic', name: 'Salicylic acid', what: 'BHA. Clears inside the pores and calms breakouts.' },
  panthenol: { id: 'panthenol', name: 'Panthenol', what: 'Pro-vitamin B5. Soothes, hydrates and helps skin repair.' },
  zinc: { id: 'zinc', name: 'Zinc oxide', what: 'Mineral UV filter, gentle on reactive skin.' },
}
// Her products (all owned) and the viral serum she scans: the same job as her niacinamide.
const PRODUCTS = {}
const product = (id, name, category, ingredients, extra = {}) => {
  PRODUCTS[id] = {
    id, name, brand: extra.brand || 'Nuvé Skin', category, price: null, barcode: null, image_url: null, ideal_for: null,
    key_ingredients: extra.keys || ingredients.slice(1, 4), ingredients, ingredients_text: ingredients.map(i => i[0].toUpperCase() + i.slice(1)).join(', '),
  }
  return id
}
const P = {
  cleanser: product(900001, 'Gentle Gel Cleanser', 'cleanser', ['water', 'glycerin', 'coco-glucoside', 'panthenol', 'allantoin', 'citric acid']),
  niacinamide: product(900002, 'Niacinamide 5% Serum', 'serum', ['water', 'niacinamide', 'glycerin', 'panthenol', 'sodium hyaluronate'], { keys: ['niacinamide', 'glycerin'] }),
  cream: product(900003, 'Barrier Cream', 'moisturizer', ['water', 'glycerin', 'ceramide np', 'squalane', 'cholesterol', 'shea butter']),
  spf: product(900004, 'Fluid Sunscreen SPF 50', 'sunscreen', ['water', 'zinc oxide', 'glycerin', 'squalane', 'tocopherol']),
  balm: product(900005, 'Cleansing Balm', 'cleanser', ['caprylic/capric triglyceride', 'glycerin', 'polyglyceryl-10 laurate', 'tocopherol']),
  bha: product(900006, 'BHA 2% Liquid', 'exfoliant', ['water', 'salicylic acid', 'glycerin', 'panthenol'], { keys: ['salicylic acid'] }),
  azelaic: product(900007, 'Azelaic Acid 10% Gel', 'serum', ['water', 'azelaic acid', 'glycerin', 'panthenol'], { keys: ['azelaic acid'] }),
  repair: product(900008, 'Panthenol Repair Serum', 'serum', ['water', 'panthenol', 'glycerin', 'allantoin', 'madecassoside']),
  viral: product(950001, 'Pore Refining Serum', 'serum', ['water', 'niacinamide', 'zinc pca', 'glycerin', 'butylene glycol', 'fragrance'], { brand: 'Viral brand', keys: ['niacinamide', 'zinc pca'] }),
}
const step = (key, action, id, keys, extra = {}) => ({
  key, action, product: `Nuvé Skin ${PRODUCTS[id].name}`, product_id: id, image_url: null, owned: true, acks: null, issues: [], want: [],
  keys: keys.map(k => KEYS[k]), why: KEYS[keys[0]].what, cats: [key], days: null, ...extra,
})
const MORNING = [
  step('cleanser', 'Cleanse', P.cleanser, ['glycerin']),
  step('serum', 'Serum', P.niacinamide, ['niacinamide']),
  step('moisturizer', 'Moisturize', P.cream, ['ceramides', 'glycerin']),
  step('sunscreen', 'SPF 50', P.spf, ['zinc']),
]
const EVENING = [
  step('remover', 'Remove makeup & SPF', P.balm, ['glycerin']),
  step('cleanser', 'Cleanse', P.cleanser, ['glycerin']),
  step('exfoliant', 'Exfoliate', P.bha, ['salicylic'], { days: daysFor('exfoliation'), night: 'exfoliation' }),
  step('treatment', 'Azelaic acid', P.azelaic, ['azelaic'], { days: daysFor('retinoid'), night: 'retinoid' }),
  step('serum', 'Repair', P.repair, ['panthenol'], { days: daysFor('repair'), night: 'repair' }),
  step('moisturizer', 'Moisturize', P.cream, ['ceramides', 'glycerin']),
].filter(s => !Array.isArray(s.days) || s.days.length) // only the nights her week has

// Dekod: the first scan and today's, a little better.
const scan = (days, s) => ({
  id: `dekod-${days}`, user_id: ID, created_at: ago(days),
  result: {
    ok: true, version: 2, light: 'ok', summary: (globalThis.localStorage?.getItem('skynkod_language') === 'fr') ? (days ? 'Quelques boutons visibles sur le menton, de légères rougeurs sur les joues.' : 'Peau plus calme : moins de boutons, de légères rougeurs.') : (days ? 'Some visible spots on the chin, light redness on the cheeks.' : 'Calmer skin: fewer spots, light redness.'),
    points: Object.fromEntries(Object.entries(s).map(([k, score]) => [k, { score, note: '', tip: '' }])),
  },
})
const DEKOD = [
  scan(0, { redness: 2, shine: 3, blemishes: 3, blackheads: 2, dryness: 1, spots: 3, radiance: 2 }),
  scan(16, { redness: 6, shine: 6, blemishes: 7, blackheads: 4, dryness: 2, spots: 4, radiance: 4 }),
]

// Koda: one conversation about tonight.
const SHOWCASE_FR = globalThis.localStorage?.getItem('skynkod_language') === 'fr'
const CHAT = (SHOWCASE_FR ? [
  ['user', 'Je peux mettre mon acide azélaïque ce soir ? Mes joues sont un peu chaudes.', 3],
  ['assistant', 'Pas ce soir, Alex. Des joues chaudes et un peu rouges, c’est le signe que ta peau a besoin d’une soirée calme : nettoyant, ton Panthenol Repair Serum, puis ta Barrier Cream. Ton acide azélaïque revient à ta prochaine soirée soin, comme prévu dans Rekod.', 2],
] : [
  ['user', 'Can I use my azelaic acid tonight? My cheeks feel a bit warm.', 3],
  ['assistant', 'Not tonight, Alex. Warm, slightly red cheeks mean your skin needs a calm evening: cleanser, your Panthenol Repair Serum, then your Barrier Cream. Your azelaic acid comes back on your next treatment night, as planned in Rekod.', 2],
]).map(([role, content, minutes], i) => ({ id: `chat-${i}`, user_id: ID, conversation_id: 'showcase', role, content, created_at: new Date(new Date().setHours(9, 58 - minutes, 0, 0)).toISOString(), timestamp: new Date(new Date().setHours(9, 58 - minutes, 0, 0)).toISOString() }))

const USER = {
  id: ID, email: 'alex@example.com', first_name: 'Alex', onboarding_complete: true, skin_type: 'Combination',
  skin_concerns: ['Acne', 'Redness'], skin_goal: 'Clear skin', skin_goals: ['Clear skin', 'Calm skin'], acne_types: [],
  skin_conditions: [], avoid_ingredients: [], pregnancy: null, consent_health_at: ago(20), consent_dekod_at: ago(20), consent_koda_at: ago(20),
  premium_until: new Date(Date.now() + 300 * DAY).toISOString(), created_at: ago(30), preferences: {}, skin_profile: {},
}

// PostgREST filters used by the catalogue: id=eq.X and id=in.(X,Y).
const idsIn = url => {
  const q = decodeURIComponent(url.split('?')[1] || '')
  const one = q.match(/(?:^|&)id=eq\.(\d+)/)
  const many = q.match(/(?:^|&)id=in\.\(([^)]*)\)/)
  return one ? [Number(one[1])] : many ? many[1].split(',').map(Number) : Object.keys(PRODUCTS).map(Number)
}
const SHELF = Object.values(P).filter(id => id !== P.viral).map((id, i) => ({
  id: `up-${id}`, user_id: ID, product_id: id, product_name: PRODUCTS[id].name, brand: PRODUCTS[id].brand, category: PRODUCTS[id].category,
  status: 'owned', created_at: ago(40 - i), opened_at: ago(30 - i), expires_at: null, pao_months: 12,
}))

const TABLES = {
  products: url => idsIn(url).map(id => PRODUCTS[id]).filter(Boolean),
  user_products: url => {
    const one = decodeURIComponent(url).match(/product_id=eq\.(\d+)/)
    return one ? SHELF.filter(r => r.product_id === Number(one[1])) : SHELF
  },
  users: () => [USER],
  rekod_plans: () => [{ user_id: ID, plan: PLAN }],
  routines: () => [
    { id: 'r-m', user_id: ID, type: 'morning', steps: MORNING, created_at: ago(16) },
    { id: 'r-e', user_id: ID, type: 'evening', steps: EVENING, created_at: ago(16) },
  ],
  dekod_results: () => DEKOD,
  chat_history: () => [...CHAT].reverse(),
  journal_entries: () => [10, 7, 4, 2, 1].map(d => ({ id: `j-${d}`, user_id: ID, date: dateAgo(d), mood: 'good', skin_state: 'balanced', skin_conditions: d > 6 ? ['New pimple'] : [], products_used: [], notes: null, sleep_hours: 7, sleep_quality: 'good', created_at: ago(d) })),
  skin_checkins: () => [{ id: 'c-1', user_id: ID, created_at: ago(2), overall: 'better', concerns: ['Acne'] }],
}

// One row or many, as PostgREST would send them for this request.
export const answer = (url, method) => {
  if (method !== 'GET' && method !== 'HEAD') return []
  const path = url.replace(/^https:\/\/[^/]+/, '').split('?')[0]
  const table = path.startsWith('/rest/v1/') ? path.slice(9) : null
  return table && TABLES[table] ? TABLES[table](url) : []
}
