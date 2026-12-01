// Rekod v2, every skin issue gets its own care (Lita, 2026-12-02: "le kétoconazole pour
// l'acné fongique… pour toutes les problématiques de l'app"). Three kinds of care:
//   - a gauge: an issue she ticked counts a little in the gauges even when it isn't
//     one of her Rekod goals (oily skin → pores, marks after spots → dark spots…);
//   - a product step Skynkod can choose (not a medicine), like a sulfur or zinc
//     pyrithione wash for fungal acne;
//   - a medicine: never chosen by Skynkod (we are not doctors). It shows in her
//     routine as "Ask your doctor about…", with no product, until her doctor
//     prescribes it: then it becomes her own "Your treatment" step.
// Pure (no app imports). Rulebook section 4 ter, to be reviewed by the dermatologist.

// Her issues, from the photos she tapped, her concerns, her acne types and her diagnoses.
const CONCERN_ISSUE = { Oily: 'oily-skin', 'Large pores': 'enlarged-pores', Dryness: 'dry-skin', Dehydration: 'dehydrated-skin', Dullness: 'dullness', 'Dark spots': 'pih', 'Fine lines': 'fine-lines', Redness: 'redness', Sensitivity: 'sensitive-skin', Milia: 'milia' }
const ACNE_ISSUE = { Comedonal: 'comedonal-acne', Inflammatory: 'inflammatory-acne', Cystic: 'cystic-acne', Hormonal: 'hormonal-acne', Fungal: 'fungal-acne' }
const CONDITION_ISSUE = { Rosacea: 'rosacea', Eczema: 'eczema', 'Perioral dermatitis': 'perioral-dermatitis', 'Seborrheic dermatitis': 'seborrheic-dermatitis', Psoriasis: 'facial-psoriasis', Melasma: 'melasma' }
export const issuesOf = (profile = {}) => new Set([
  ...(profile.issues || []),
  ...(profile.skin_concerns || []).map(c => CONCERN_ISSUE[c]),
  ...(profile.acne_types || []).map(a => ACNE_ISSUE[a]),
  ...(profile.skin_conditions || []).map(c => CONDITION_ISSUE[c]),
].filter(Boolean))

// An issue she ticked fills its gauge a little, even when it isn't one of her goals.
export const HIDDEN_WEIGHT = 0.35
const GAUGE_OF = {
  'comedonal-acne': ['pores', 'clear'], 'inflammatory-acne': ['clear'], 'hormonal-acne': ['clear'], 'oily-skin': ['pores'],
  'enlarged-pores': ['pores'], 'sebaceous-filaments': ['pores'], 'dry-skin': ['hydration'], 'dehydrated-skin': ['hydration'], 'neck-dry': ['hydration'],
  dullness: ['glow'], 'uneven-texture': ['glow'], 'acne-scars': ['glow'], pih: ['spots'], 'sun-spots': ['spots'], 'sun-damage': ['spots', 'antiaging'],
  melasma: ['spots'], 'post-acne-redness': ['spots'], redness: ['calm'], 'visible-vessels': ['calm'], 'sensitive-skin': ['calm'], rosacea: ['calm'], eczema: ['hydration', 'calm'],
  'fine-lines': ['antiaging'], 'deep-wrinkles': ['antiaging'], sagging: ['antiaging'], 'volume-loss': ['antiaging'],
}
export const hiddenGauges = (profile = {}, goals = []) => {
  const out = {}
  for (const id of issuesOf(profile)) for (const g of GAUGE_OF[id] || []) if (!goals.includes(g)) out[g] = HIDDEN_WEIGHT
  return out
}

// Medicines: only a doctor prescribes them. `rx`: when her own treatment list has one of
// these, her treatment step is already there and this one goes.
export const DOCTOR_CARE = {
  'fungal-acne': { med: 'Ketoconazole', rx: ['ketoconazole'], why: 'Fungal acne often clears with an antifungal like ketoconazole. It is a medicine: Skynkod is not a doctor and never prescribes it. Show your skin to a doctor: they will tell you if it suits you and how to use it.' },
  'seborrheic-dermatitis': { med: 'Ketoconazole', rx: ['ketoconazole'], why: 'Seborrheic dermatitis is often treated with an antifungal like ketoconazole. It is a medicine: Skynkod is not a doctor and never prescribes it. Ask your doctor if it suits you.' },
  rosacea: { med: 'A rosacea treatment (metronidazole, ivermectin…)', rx: ['metronidazole', 'ivermectin', 'rx_azelaic'], why: 'Rosacea calms best with a treatment a doctor prescribes, like metronidazole or ivermectin. Skynkod is not a doctor: your routine stays gentle meanwhile.' },
  'perioral-dermatitis': { med: 'A perioral dermatitis treatment', rx: ['metronidazole', 'ivermectin', 'rx_antibiotic'], why: 'Perioral dermatitis often needs a treatment a doctor prescribes. Stop any cortisone cream on your face unless your doctor told you to use it. Skynkod is not a doctor.' },
  'hormonal-acne': { med: 'A hormonal treatment', rx: [], meds: ['hormonal'], why: 'Breakouts that follow your cycle can respond to a hormonal treatment (some pills, spironolactone). Only a doctor can tell if it suits you. Skynkod is not a doctor.' },
  'cystic-acne': { med: 'A treatment for deep spots', rx: ['tretinoin', 'adapalene', 'rx_antibiotic', 'rx_benzoyl'], meds: ['isotretinoin'], why: 'Deep, painful spots usually need a prescription treatment to avoid scars. Please see a dermatologist soon. Skynkod is not a doctor.' },
  melasma: { med: 'A melasma treatment', rx: [], why: 'Melasma can be treated by a dermatologist with prescription creams or tablets. Skynkod is not a doctor: your sunscreen every morning stays the most important step.' },
  eczema: { med: 'An eczema treatment', rx: ['rx_other'], why: 'If patches itch, spread or don’t calm within 2 weeks, a doctor can prescribe a cream that calms the inflammation. Skynkod is not a doctor.' },
  'facial-psoriasis': { med: 'A psoriasis treatment', rx: ['rx_other'], why: 'Psoriasis on the face needs a treatment a doctor chooses: the skin there is thin. Skynkod is not a doctor.' },
}

// Products Skynkod may choose (not medicines), on gentle evenings.
export const PRODUCT_CARE = {
  // Zinc pyrithione or sulfur, left 2 to 3 minutes then rinsed (rulebook M6).
  'fungal-acne': { key: 'antifungal', action: 'Antifungal wash', want: ['zincpyrithione', 'sulfur'], cats: ['cleanser', 'mask', 'other'], nights: 3, tip: 'Leave it on for 2 to 3 minutes, then rinse. On these evenings it replaces your cleanser.' },
  'seborrheic-dermatitis': { key: 'antifungal', action: 'Antifungal wash', want: ['zincpyrithione', 'sulfur'], cats: ['cleanser', 'mask', 'other'], nights: 3, tip: 'Leave it on for 2 to 3 minutes on the flaky areas, then rinse. On these evenings it replaces your cleanser.' },
}

// Advice that a doctor gives (procedures, not products), said on the step it belongs to.
export const DOCTOR_TIPS = {
  'post-acne-redness': ['serum', 'Red marks that last months fade best with a vascular laser at a dermatologist’s.'],
  'visible-vessels': ['sunscreen', 'Heat, hot drinks and alcohol can make red lines show more. A dermatologist can fade them with a laser.'],
  'acne-scars': ['treatment', 'Deep acne scars need a dermatologist (microneedling, laser): skincare only smooths the surface a little.'],
  'raised-scars': ['moisturizer', 'Raised scars: a silicone gel or sheet helps flatten them, and a dermatologist can treat them.'],
  'sebaceous-hyperplasia': ['moisturizer', 'Small yellowish bumps: a dermatologist can remove them; retinol may help a little.'],
  sagging: ['treatment', 'A cream can’t lift sagging skin: it keeps it smooth. A doctor can tell you what helps.'],
  'volume-loss': ['treatment', 'A cream can’t restore lost volume: a doctor can tell you what helps.'],
  'contact-dermatitis': ['moisturizer', 'If products often make your skin react, a dermatologist can run patch tests to find which ingredient it is.'],
  milia: ['eye', 'Milia don’t go with creams: a dermatologist can remove them in minutes. Never squeeze them.'],
}

// What applies to her: the medicines to ask about, the products to choose, the tips.
export const careFor = (profile = {}) => {
  const issues = issuesOf(profile)
  const meds = profile.meds || []
  const doctor = []
  const seen = new Set()
  for (const id of issues) {
    const d = DOCTOR_CARE[id]
    if (!d || seen.has(d.med)) continue
    // Already prescribed: her own treatment step is in her routine.
    if (d.rx.some(r => meds.includes(r)) || (d.meds || []).some(m => meds.includes(m))) continue
    seen.add(d.med)
    doctor.push({ issue: id, ...d })
  }
  const products = [...new Map([...issues].filter(id => PRODUCT_CARE[id]).map(id => [PRODUCT_CARE[id].key, { issue: id, ...PRODUCT_CARE[id] }])).values()]
  const tips = [...issues].filter(id => DOCTOR_TIPS[id]).map(id => ({ issue: id, step: DOCTOR_TIPS[id][0], text: DOCTOR_TIPS[id][1] }))
  return { issues, doctor, products, tips }
}

// A medicine to ask about, as a step of her evening routine: no product, optional.
export const doctorStep = d => ({
  key: `doctor-${d.issue}`,
  action: 'Ask your doctor',
  product: d.med,
  product_id: null,
  image_url: null,
  owned: false,
  days: null,
  acks: null,
  issues: [],
  want: [],
  keys: [],
  doctor: true,
  optional: true,
  optionalNote: 'optional',
  why: d.why,
})
