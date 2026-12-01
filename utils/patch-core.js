// "New product" mode (Lita, 2026-10-25): test a new product on a small area,
// and one new product at a time. On a small area of the jawline, morning and
// evening, for 3 to 5 days (Lita, 2026-12-02): the face's own skin shows
// irritation and spots, and an allergy can take days to show. Light on purpose:
//   - offered only to sensitive skin, allergies, or for a strong active;
//   - offered once, right when she adds or opens the product;
//   - after 2 "No thanks", never offered again;
//   - asked on day 5; left unanswered for another week, it's dropped.
// Pure rules (no app imports), so the tests can run them.

const DAY = 86400000
export const NEW_PRODUCT_WAIT_DAYS = 7
export const PATCH_DAYS = 5
const REACTIVE = ['Rosacea', 'Eczema', 'Perioral dermatitis', 'Seborrheic dermatitis']

// Does this person need the test for this product?
export const needsPatchTest = ({ profile, active }) => !!(
  active
  || (profile?.avoid_ingredients || []).length
  || (profile?.skin_concerns || []).includes('Sensitivity')
  || (profile?.skin_conditions || []).some(c => REACTIVE.includes(c))
  || profile?.fragile
)

export const canOffer = ({ state, productId, profile, active }) =>
  needsPatchTest({ profile, active }) && (state?.declines || 0) < 2 && !state?.tests?.[productId]

const dayStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime() }

// The test waiting for its answer: from the morning of day 5, for a week.
export const testDue = (state, now = new Date()) => Object.values(state?.tests || {})
  .filter(t => !t.result && dayStart(now) >= dayStart(t.at) + PATCH_DAYS * DAY && now - new Date(t.at) < (PATCH_DAYS + 7) * DAY)
  .sort((a, b) => new Date(a.at) - new Date(b.at))[0] || null

// The morning the test ends (for the reminder).
export const testMorning = test => new Date(dayStart(test.at) + PATCH_DAYS * DAY)

// Another product started less than a week ago: one at a time.
// started: [{ id, name, date }]
export const recentOther = ({ productId, started = [], now = new Date(), wait = NEW_PRODUCT_WAIT_DAYS }) => {
  const recent = started
    .filter(s => s.id !== productId && now - new Date(s.date) < wait * DAY && now >= new Date(s.date))
    .sort((a, b) => new Date(b.date) - new Date(a.date))[0]
  return recent ? { ...recent, until: new Date(dayStart(recent.date) + wait * DAY) } : null
}
