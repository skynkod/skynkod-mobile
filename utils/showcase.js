// The showcase (Lita, 2026-11-12): in the web preview only, ?app-preview&showcase
// fills the app's real screens with Alex's sample data, to photograph them for the
// website. It answers the app's calls to Supabase from showcase-data.js instead of
// the server. Never in the real app: development builds on the web only.
import { Platform } from 'react-native'

export const SHOWCASE = typeof __DEV__ !== 'undefined' && __DEV__ && Platform.OS === 'web' && /[?&]showcase\b/.test(globalThis.location?.search || '')

if (SHOWCASE) {
  const { answer } = require('./showcase-data')
  const realFetch = globalThis.fetch.bind(globalThis)
  globalThis.__showcaseLog = []
  // Read by refreshRekodRoutine: the sample routine is shown as it is, not rebuilt.
  globalThis.__SKYNKOD_SHOWCASE = true
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url
    if (!/supabase\.co/.test(url)) return realFetch(input, init)
    const method = (init.method || 'GET').toUpperCase()
    let body = answer(url, method, init.body)
    // .single() / .maybeSingle() ask PostgREST for one object, not a list.
    const accept = String(new Headers(init.headers || {}).get('accept') || '')
    if (accept.includes('vnd.pgrst.object')) body = Array.isArray(body) ? (body[0] ?? null) : body
    globalThis.__showcaseLog.push(`${method} ${url.replace(/^https:\/\/[^/]+/, '')}`)
    return new Response(JSON.stringify(body === undefined ? [] : body), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try { globalThis.localStorage?.setItem('premium_00000000-0000-0000-0000-000000000000', 'true') } catch {}
}
