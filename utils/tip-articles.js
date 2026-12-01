// Tapping the tip of the day on Home opens the article about it (Lita, 2026-12-02).
// The most specific words first.
const RULES = [
  [/hands|phone|pillowcase|fringe|hair products|pick at spots|makeup/i, 'daily-habits'],
  [/water/i, 'water-and-skin'],
  [/sunglasses/i, 'strong-sun'],
  [/spf|sunscreen/i, 'sunscreen'],
  [/sleep|bed|short night|screens off|on your back|slept/i, 'sleep-and-skin'],
]
export const tipArticle = (text = '') => (RULES.find(([rx]) => rx.test(text)) || [null, 'daily-habits'])[1]
