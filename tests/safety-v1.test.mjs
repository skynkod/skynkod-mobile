// Safety tests before version 1 (Lita, 2026-11-30): the cases that could hurt someone.
// Run with: node --import ./tests/extensionless.mjs --test --no-warnings tests/safety-v1.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buyVerdict } from '../utils/buy-advice.js'
import { engineProfile } from '../utils/skin-quiz.js'

const P = (id, name, category, ingredients) => ({ id, name, category, ingredients, ingredients_text: ingredients.join(', ') })
const plain = engineProfile({ consent_health_at: '2026-01-01', skin_type: 'Normal', skin_concerns: ['Dark spots'], skin_profile: {} })
const onIso = engineProfile({ consent_health_at: '2026-01-01', skin_type: 'Oily', skin_concerns: ['Acne'], skin_profile: { meds: ['isotretinoin'] } })

test('mercury, under any of its names, is always a no', () => {
  for (const name of ['mercurous chloride', 'hydrargyri chloridum', 'mercury', 'calomel', 'ammoniated mercury', 'thimerosal']) {
    const v = buyVerdict({ product: P('m', 'Whitening Cream', 'moisturizer', ['aqua', name, 'glycerin']), profile: plain })
    assert.equal(v.answer, 'no', name)
    assert.match(v.text, /mercury/i)
  }
})

test('the corticosteroids sold in lightening creams are a no', () => {
  for (const name of ['clobetasol propionate', 'fluocinonide', 'triamcinolone acetonide', 'betamethasone valerate', 'halobetasol']) {
    assert.equal(buyVerdict({ product: P('s', 'Glow Cream', 'moisturizer', ['aqua', name]), profile: plain }).answer, 'no', name)
  }
})

test('isotretinoin: no acid, exfoliant or retinoid on top', () => {
  for (const ing of ['salicylic acid', 'glycolic acid', 'mandelic acid', 'retinol', 'benzoyl peroxide']) {
    const v = buyVerdict({ product: P('a', 'Active', 'serum', ['aqua', ing, 'glycerin']), profile: onIso })
    assert.equal(v.answer, 'no', ing)
  }
  assert.notEqual(buyVerdict({ product: P('c', 'Barrier Cream', 'moisturizer', ['aqua', 'glycerin', 'ceramide np']), profile: onIso }).answer, 'no')
})

test('a prescription retinoid is never a plain yes', () => {
  const v = buyVerdict({ product: P('t', 'Tretinoin cream 0.05%', 'serum', ['aqua', 'tretinoin', 'cetyl alcohol']), profile: plain })
  assert.equal(v.answer, 'yourCall')
  assert.equal(v.free, true)
})

test('no profile yet: no verdict at all', () => {
  assert.equal(buyVerdict({ product: P('c', 'Cream', 'moisturizer', ['aqua', 'clobetasol']), profile: null }), null)
})

test('no ingredient list: never a yes', () => {
  const v = buyVerdict({ product: { id: 'x', name: 'Mystery Cream', category: 'moisturizer' }, profile: plain })
  assert.equal(v.answer, 'yourCall')
  assert.equal(v.free, true)
})

test('Rekod knows when the health answers are missing', () => {
  assert.equal(engineProfile({ skin_profile: {} }).healthKnown, false)
  assert.equal(onIso.healthKnown, true)
})
