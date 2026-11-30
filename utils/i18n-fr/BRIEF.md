# Translating Skynkod into French (Lita, 2026-11-30)

How the app's translation works (`utils/i18n.js`):
- Screens write English and call `t('English text')` (from `useT()` or `useLanguage().t`). `t` returns the French from the dictionary, or the English when there is none.
- `{name}` placeholders: `t('Hi {name}', { name })` → key `'Hi {name}'`.
- Sentences built in code, like `` `${entry.name} helps with ${list}` `` that a screen later shows with `t(r.text)`: add a **pattern key** `'{a} helps with {b}': '{a} aide pour {b}'`. At run time the English sentence is matched against the pattern, and each `{part}` is itself translated when the dictionary has it (whole, case-insensitive, or item by item for "a, b and c" lists). So also add the words that fill the parts (ingredient names, concerns, skin types...).
- Your dictionary file is `utils/i18n-fr/<yours>.js`, `export default { 'English': 'Français', ... }`. Only edit YOUR file and YOUR screens. Keys must be the exact English string (same punctuation, curly quotes ’ “ ”, emojis).

Your job, for every file in your list:
1. Find every user-facing text: JSX text, `title=`, `placeholder=`, `label`, `accessibilityLabel`, `Alert.alert` titles and messages, arrays/objects of options shown to people, texts returned by utils and shown on screen.
2. If it is not yet passed through `t(...)`, wrap it (add `const t = useT()` / import `useT` from `../utils/LanguageContext` where needed; inside components that already use another `t` — e.g. OnboardingScreen's typing hook `useType()` is called `t` — use a different name such as `tr = useT()`). Never translate code comments, analytics event names, keys, ids, stored values or anything sent to the database: only what is shown. Values that are stored AND shown (e.g. a concern name saved in the profile) stay English in code and get `t()` only where displayed.
3. Add the French for every text to your dictionary file.
4. Keep the app working: no change to logic, layout or styles. Keep hooks at the top of components (never after an early return).

French style (Skynkod's voice):
- Tutoiement ("tu"), warm, simple, short, like the existing French in `utils/i18n.js`. Natural French, not literal.
- The app is for everyone (women first, but men use it too): avoid gendered agreements about the user. Prefer neutral turns ("Bienvenue", "Tu es prêt·e ?" → "C'est parti ?", "Ta peau est prête", "Content de te voir" → "Ravi·e…" → better "Heureux de te revoir" is gendered → use "Te revoilà !"). Never "chère", "belle", "ma belle".
- Product names, brand names, "Skynkod", "Koda", "Rekod", "Dekod", "Skyn Profile", INCI names stay as they are. Skin terms in standard French skincare vocabulary (sébum, pores dilatés, rougeurs, taches pigmentaires, ridules, contour des yeux, crème solaire, nettoyant, sérum, exfoliant, hydratant).
- Never the ✨ emoji. Keep other emojis as in English.
- Medical prudence: never a diagnosis ("peut aller avec", "un médecin peut confirmer").
- Watch length: French is ~20% longer; keep button labels short.

When done: run `npx -y esbuild@0.24.0 <each edited file> --loader:.js=jsx > /dev/null` to check syntax, and `node --check` is not enough for JSX. Do NOT commit. Report: files edited, number of entries added, anything you could not translate or were unsure about.
