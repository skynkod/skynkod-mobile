// The skin-advice cases found by the 30 Nov 2026 audit: each one must stay fixed.
import assert from 'node:assert/strict'
import { productMatch, isUnsuitable, notRightNow, findIngredients } from '../utils/ingredients-guide.js'
import { buyVerdict } from '../utils/buy-advice.js'
import { checkRoutine, activesOf } from '../utils/routine-checks.js'

const product = (ingredients, extra = {}) => ({ id: Math.random(), name: 'Test', category: 'serum', ingredients_text: ingredients.join(', '), ingredients, key_ingredients: [], ...extra })
const ids = p => findIngredients(p).map(f => f.entry.id)

// 1. Brackets no longer hide an ingredient: walnut seed oil is a nut.
const nuts = { avoid_ingredients: ['Nuts'] }
assert.ok(productMatch(product(['aqua', 'juglans regia (walnut) seed oil']), nuts).avoid.length)
assert.ok(productMatch(product(['juglans regia (walnut) shell powder', 'prunus armeniaca (apricot) seed powder'], { category: 'exfoliant' }), nuts).avoid.length)
assert.ok(productMatch(product(['vitellaria paradoxa butter', 'prunus dulcis oil'], { category: 'lip care' }), nuts).avoid.length)
assert.ok(ids(product(['glycine soja (soybean) oil'])).includes('heavyoils'))

// 2. Formaldehyde releasers are not urea, and they're an eczema trigger.
const eczema = { skin_type: 'Dry', skin_concerns: ['Dryness'], skin_conditions: ['Eczema'] }
const releaser = product(['aqua', 'glycerin', 'diazolidinyl urea', 'imidazolidinyl urea'], { category: 'moisturizer' })
assert.ok(!ids(releaser).includes('urea'))
assert.ok(ids(releaser).includes('formaldehyde'))
assert.notEqual(productMatch(releaser, eczema).tone, 'success')
assert.ok(ids(product(['aqua', 'urea'])).includes('urea'))

// 3. A missing list never says "fine" for pregnancy or allergies.
const pregnant = { skin_type: 'Normal', pregnancy: 'pregnant', skin_concerns: ['Redness'] }
const keyOnly = { id: 1, name: 'X', category: 'serum', ingredients: [], key_ingredients: ['niacinamide'] }
const m3 = productMatch(keyOnly, pregnant)
assert.ok(m3.care.some(c => c.safety && /pregnant/.test(c.text)))
assert.notEqual(m3.tone, 'success')
assert.notEqual(buyVerdict({ product: keyOnly, profile: pregnant, owned: [] }).answer, 'yes')
assert.ok(productMatch(keyOnly, nuts).care.some(c => /can't check for nuts/.test(c.text)))

// 4. Lip balms are checked for irritants on sensitive or eczema-prone skin and on chapped lips.
const balm = product(['petrolatum', 'lanolin', 'menthol', 'camphor', 'parfum'], { category: 'lip care' })
assert.notEqual(productMatch(balm, { skin_type: 'Sensitive', skin_conditions: ['Eczema'], skin_concerns: ['Chapped lips'] }).tone, 'success')
assert.notEqual(productMatch(balm, { skin_type: 'Normal', skin_concerns: ['Chapped lips'] }).tone, 'success')

// 5. Essential oils are fragrance; extracts of the same plants are not.
const oils = product(['aqua', 'lavandula angustifolia (lavender) oil', 'citrus bergamia (bergamot) fruit oil'])
assert.ok(productMatch(oils, { avoid_ingredients: ['Fragrance'] }).avoid.length)
assert.ok(ids(product(['salvia sclarea (clary sage) oil'])).includes('essentialoils'))
assert.ok(!ids(product(['rosmarinus officinalis leaf extract', 'citrus aurantium dulcis (orange) fruit water'])).includes('essentialoils'))
assert.ok(!isUnsuitable(productMatch(product(['aqua', 'rosmarinus officinalis leaf extract']), { skin_type: 'Sensitive', skin_conditions: ['Rosacea'] })))

// 6. Lavender doesn't help acne; tea tree may.
const acne = { skin_type: 'Oily', skin_concerns: ['Acne'] }
assert.ok(!productMatch(product(['aqua', 'lavandula angustifolia oil']), acne).good.some(g => /acne/i.test(g.text || '')))
assert.ok(ids(product(['melaleuca alternifolia (tea tree) leaf oil'])).includes('teatree'))

// 7. Salicylic peels in pregnancy: avoid. Benzoyl peroxide: a word with the doctor.
assert.equal(productMatch(product(['aqua', 'salicylic acid'], { name: 'BHA 30% Peel', category: 'exfoliant' }), pregnant).tone, 'danger')
assert.ok(productMatch(product(['aqua', 'benzoyl peroxide']), pregnant).care.some(c => /doctor/i.test(c.text)))

// 8. Hydroquinone is never "great"; on deeper skin it's avoid. Steroids are avoid for everyone.
const spots = { skin_type: 'Normal', skin_concerns: ['Dark spots'] }
assert.notEqual(productMatch(product(['aqua', 'hydroquinone'], { name: 'HQ 4% cream' }), spots).tone, 'success')
assert.equal(productMatch(product(['aqua', 'hydroquinone']), { ...spots, tone: 4 }).tone, 'danger')
assert.equal(productMatch(product(['aqua', 'clobetasol propionate', 'hydroquinone']), spots).tone, 'danger')

// 9–10. Rosacea: AHAs, benzoyl peroxide and AHA salts are flagged.
const rosacea = { skin_type: 'Sensitive', skin_conditions: ['Rosacea'] }
assert.notEqual(productMatch(product(['aqua', 'lactic acid', 'mandelic acid', 'ascorbic acid']), rosacea).tone, 'success')
assert.notEqual(productMatch(product(['aqua', 'benzoyl peroxide']), rosacea).tone, 'success')
assert.ok(ids(product(['aqua', 'ammonium glycolate'])).includes('glycolic'))

// 11. Coconut water and olive leaf extract aren't oils.
assert.ok(!isUnsuitable(productMatch(product(['cocos nucifera (coconut) water', 'olea europaea (olive) leaf extract', 'theobroma cacao (cocoa) extract']), acne)))
assert.ok(ids(product(['cocos nucifera (coconut) oil'])).includes('coconut'))

// 12. A sunscreen isn't refused for one ester.
const fluid = product(['aqua', 'homosalate', 'ethylhexyl palmitate', 'zinc oxide'], { name: 'Fluid SPF 50', category: 'sunscreen' })
assert.ok(!isUnsuitable(productMatch(fluid, acne)))

// 13. Tazarotene and retinoic acid are retinoids.
assert.equal(productMatch(product(['aqua', 'tazarotene']), pregnant).tone, 'danger')
assert.equal(productMatch(product(['aqua', 'retinoic acid']), pregnant).tone, 'danger')

// 14–15. Routine checks: two retinoids, retinoid + benzoyl peroxide, and an SPF lip balm isn't sunscreen.
const ret = product(['aqua', 'retinol'], { id: 1, name: 'Retinol serum' })
const ret2 = product(['aqua', 'retinal'], { id: 2, name: 'Retinal cream', category: 'moisturizer' })
const bpo = product(['aqua', 'benzoyl peroxide'], { id: 3, name: 'BPO gel' })
const night = checkRoutine({ period: 'evening', steps: [{ product_id: 1 }, { product_id: 2 }, { product_id: 3 }], productsById: { 1: ret, 2: ret2, 3: bpo } })
assert.ok(night.some(i => i.title === 'Two retinoids on the same day'))
assert.ok(night.some(i => i.title === 'Retinoid and benzoyl peroxide together'))
const lipSpf = product(['petrolatum', 'zinc oxide'], { id: 4, name: 'Lip balm SPF 30', category: 'lip care' })
assert.equal(activesOf(lipSpf).spf, false)
const morning = checkRoutine({ period: 'morning', steps: [{ product_id: 4 }], productsById: { 4: lipSpf }, otherSteps: [{ product_id: 1 }], otherProductsById: { 1: ret } })
assert.ok(morning.some(i => i.title === 'Add sunscreen in the morning'))
assert.equal(activesOf(product(['aqua', 'zinc oxide'], { name: 'Day cream SPF 30', category: 'moisturizer' })).spf, true)

// 16. Irritated skin: fragrance, menthol and alcohol wait.
const gel = product(['alcohol denat.', 'aqua', 'menthol', 'parfum'], { category: 'moisturizer' })
assert.ok(notRightNow(gel, findIngredients(gel), { states: ['irritated'] }))

// 18. "Sahara" is not an AHA.
const sahara = product(['aqua', 'glycerin'], { name: 'Sahara Glow Cream', category: 'moisturizer' })
assert.equal(notRightNow(sahara, findIngredients(sahara), { states: ['irritated'] }), null)

// 19–20. SLES and drying actives are no longer "Eczema friendly".
assert.ok(!productMatch(product(['aqua', 'sodium laureth sulfate'], { category: 'cleanser' }), eczema).good.some(g => g.text === 'Eczema friendly'))
assert.ok(!productMatch(product(['aqua', 'salicylic acid', 'benzoyl peroxide']), eczema).good.some(g => g.text === 'Eczema friendly'))

// 23. CI numbers of mineral filters are read.
assert.ok(ids(product(['aqua', 'ci 77891', 'ci 77947'])).includes('zincoxide'))

console.log('audit 2026-11-30: all cases pass')
