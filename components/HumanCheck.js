import React, { useCallback, useRef, useState } from 'react'
import { Modal, View, Text, Pressable, Platform, StyleSheet } from 'react-native'
import { useColors } from './ui'
import { useLanguage } from '../utils/LanguageContext'
import { GTYPE, GFW } from './glossy'

// Cloudflare Turnstile before signing up, signing in or resetting a password (security
// audit 2026-12-02). skynkod.com/captcha runs the check inside the app and sends back a
// one-time token; Supabase checks it with the secret. Most people see it for a second.
let WebView = null
try { WebView = require('react-native-webview').WebView } catch { /* web preview */ }

const CHECK_URL = 'https://skynkod.com/captcha/'
const GIVE_UP_MS = 25000

// const { humanCheck, humanCheckView } = useHumanCheck()
// const captchaToken = await humanCheck()   // a token, or null (web preview, offline, cancelled)
export const useHumanCheck = () => {
  const colors = useColors()
  const { t, language } = useLanguage()
  const [open, setOpen] = useState(false)
  const [interactive, setInteractive] = useState(false)
  const pending = useRef(null)
  const timer = useRef(null)

  const finish = useCallback((token) => {
    clearTimeout(timer.current)
    setOpen(false)
    setInteractive(false)
    const resolve = pending.current
    pending.current = null
    if (resolve) resolve(token || null)
  }, [])

  const humanCheck = useCallback(() => {
    // The web preview (development only) has no web view: no token, Supabase decides.
    if (Platform.OS === 'web' || !WebView) return Promise.resolve(null)
    if (pending.current) pending.current(null)
    return new Promise((resolve) => {
      pending.current = resolve
      setInteractive(false)
      setOpen(true)
      timer.current = setTimeout(() => finish(null), GIVE_UP_MS)
    })
  }, [finish])

  const onMessage = useCallback((event) => {
    let data = null
    try { data = JSON.parse(event.nativeEvent.data) } catch { return }
    if (!data?.skynkodCaptcha) return
    if (data.type === 'token') finish(data.value)
    else if (data.type === 'interactive') { clearTimeout(timer.current); setInteractive(true) }
    else if (data.type === 'error') finish(null)
  }, [finish])

  const humanCheckView = open && WebView ? (
    <Modal transparent animationType="fade" visible onRequestClose={() => finish(null)}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.card || colors.background, borderColor: colors.border }]}>
          <Text style={[GTYPE.bodyStrong, { color: colors.text, textAlign: 'center' }]}>
            {interactive ? t('Tap the box to confirm you’re not a robot.') : t('Quick security check…')}
          </Text>
          <View style={styles.web}>
            <WebView
              source={{ uri: `${CHECK_URL}?lang=${language === 'en' ? 'en' : 'fr'}` }}
              onMessage={onMessage}
              onError={() => finish(null)}
              originWhitelist={['https://*']}
              javaScriptEnabled
              style={{ backgroundColor: 'transparent' }}
            />
          </View>
          <Pressable onPress={() => finish(null)} hitSlop={10} accessibilityRole="button">
            <Text style={[GTYPE.caption, { color: colors.muted, textAlign: 'center', ...GFW('600') }]}>{t('Cancel')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  ) : null

  return { humanCheck, humanCheckView }
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 24 },
  card: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 12 },
  web: { height: 80, overflow: 'hidden' },
})
