// One small tip under the routine of the moment, a different one each day
// (Lita, 2026-10-25): water and sun by day, sleep and gentle habits at night.

export const DAY_TIPS = [
  'Drink a glass of water now. Your skin needs it too.',
  'Outside for a while? Reapply your SPF every 2 hours.',
  'SPF on your neck and ears too, not just your face.',
  'Keep a water bottle close and sip through the day.',
  'Sunglasses protect the thin skin around your eyes.',
  'Hands off your face: fewer germs, fewer breakouts.',
  'Clean your phone screen: it touches your cheek all day.',
]

export const EVENING_TIPS = [
  'Get enough sleep tonight: 7 to 9 hours helps your skin repair.',
  'Remove your sunscreen and makeup before bed, always.',
  'Change your pillowcase once a week.',
  'Screens off a little earlier tonight for better sleep.',
  'Don’t pick at spots before bed. Let them heal.',
  'A glass of water before bed, not a big one.',
  'Sleep on your back when you can: fewer creases on your face.',
]

// Where she gets breakouts (Lita, 2026-11-06): her own habits come back every other day.
const ZONE_TIPS = {
  day: { forehead: ['Breakouts on your forehead? Keep hair products and your fringe off your skin.'], cheeks: ['Clean your phone screen: it touches your cheek all day.'] },
  evening: { cheeks: ['Change your pillowcase once a week.'] },
}

const dayOfYear = (date) => Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 86400000)

// The morning after a short night (Lita, 2026-12-01): real tips for a fresher face,
// three a morning: one for the eyes, one for hydration, one for glow or care.
export const isShortNight = (hours, quality) => (hours != null && Number(hours) < 6) || quality === 'bad'
const SHORT_NIGHT = {
  eyes: [
    'Puffy eyes? Press something cold on them for a minute: a spoon from the fridge or a cold wet flannel. Cold brings the swelling down.',
    'Eye patches from the fridge: 10 minutes while you get ready, then your eye cream. Caffeine patches help the puffiness go down.',
  ],
  water: [
    'Start with a big glass of water: after a short night you’re often a little dehydrated, and a tired face shows it.',
    'Hydrating serum on damp skin, then your moisturizer: well-hydrated skin looks less tired.',
  ],
  glow: [
    'One minute of gentle massage with your moisturizer, from the middle of your face outwards: it helps the puffiness go down.',
    'For a brighter face: a touch of cream blush on your cheeks, and a little concealer only at the inner corner of your eyes.',
    'Tired skin reacts more easily: no scrub and no new product today, and your sunscreen as always.',
    'Tonight, try to go to bed 30 minutes earlier with your head a little raised: less puffiness tomorrow.',
  ],
}
// `eyePatches`: she owns eye patches, so they come first for the eyes.
export const shortNightTips = ({ date = new Date(), eyePatches = false } = {}) => {
  const d = dayOfYear(date)
  return [
    eyePatches ? SHORT_NIGHT.eyes[1] : SHORT_NIGHT.eyes[d % 2],
    SHORT_NIGHT.water[d % 2],
    SHORT_NIGHT.glow[d % SHORT_NIGHT.glow.length],
  ]
}

// `sleptHours`: last night, from her morning answer. A short night comes first in the evening.
// `zones`: where she gets breakouts, from her sign-up.
export const tipOfTheMoment = ({ period, date = new Date(), sleptHours = null, zones = [] }) => {
  if (period === 'evening' && sleptHours != null && sleptHours < 6) {
    return { text: 'You slept {n} h last night. Try to go to bed a little earlier tonight.', params: { n: sleptHours } }
  }
  const mine = [...new Set(zones.flatMap(z => ZONE_TIPS[period === 'evening' ? 'evening' : 'day'][z] || []))]
  if (mine.length && dayOfYear(date) % 2 === 0) return { text: mine[(dayOfYear(date) / 2) % mine.length], params: {} }
  const list = period === 'evening' ? EVENING_TIPS : DAY_TIPS
  return { text: list[dayOfYear(date) % list.length], params: {} }
}
