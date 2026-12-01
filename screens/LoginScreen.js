import React, { useState, useEffect } from 'react'
import { View, Text, StyleSheet, Alert, Pressable, Image } from 'react-native'
import * as Linking from 'expo-linking'
import * as AppleAuthentication from 'expo-apple-authentication'
import { supabase, signUp, signIn } from '../utils/supabase'
import { logError } from '../utils/errorLogger'
import { useT } from '../utils/LanguageContext'
import { Screen, Card, Input, Button, Banner, SegmentedControl, useColors } from '../components/ui'
import { SPACING, TYPE } from '../utils/theme'
import { GlossyScope, GTYPE, GFW } from '../components/glossy'

import { readAuthParams, socialProviders, signInWithGoogle, signInWithApple } from '../utils/social-auth'
import { PASSWORD_RULE, PASSWORD_HINT, passwordOk } from '../utils/password-rules'
import { useHumanCheck } from '../components/HumanCheck'

// Reset links already used in this run of the app.
const handledLinks = new Set()

const LOGO = require('../assets/images/skynkod-logo.png')

function LoginScreenInner({ onLogin, onNew }) {
  const colors = useColors()
  const t = useT()
  // Cloudflare Turnstile before every sign-in, sign-up and reset email (security audit 2026-12-02).
  const { humanCheck, humanCheckView } = useHumanCheck()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState('signin')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [resetStep, setResetStep] = useState('email')
  const isSignUp = mode === 'signup'
  const isReset = mode === 'reset'

  const switchMode = (m) => {
    // New accounts are made at the end of the sign-up journey (audit 2026-10-28).
    if (m === 'signup' && onNew) return onNew()
    setMode(m)
    setError(null)
    setNotice(null)
    setPassword('')
    setResetStep('email')
  }

  // Forgot password, step 2: the email link reopens the app with a one-time code (?code=...).
  const recoveryUrl = Linking.useLinkingURL()
  useEffect(() => {
    if (!recoveryUrl || !recoveryUrl.includes('reset-password')) return
    // The same link is handed back every time this screen opens: use it once (bug hunt 2026-12-01).
    if (handledLinks.has(recoveryUrl)) return
    handledLinks.add(recoveryUrl)
    const params = readAuthParams(recoveryUrl)
    // PKCE (security audit 2026-12-02): the link holds a one-time code; only this phone,
    // which asked for the email, can turn it into a session.
    if (!params.code) {
      setMode('reset')
      setError(t(params.error_description) || t('This link has expired. Please ask for a new one.'))
      return
    }
    supabase.auth.exchangeCodeForSession(params.code)
      .then(({ error: sessionError }) => {
        setMode('reset')
        setError(null)
        setPassword('')
        if (sessionError) {
          logError('LoginScreen_resetLinkSession', sessionError, {}, 'warn')
          return setError(t('This link has expired. Please ask for a new one.'))
        }
        setResetStep('newPassword')
        setNotice(t('Choose your new password.'))
      })
      .catch(sessionError => {
        logError('LoginScreen_resetLinkSession', sessionError, {}, 'warn')
        setMode('reset')
        setError(t('This link has expired. Please ask for a new one.'))
      })
  }, [recoveryUrl])

  // Step 1: Supabase emails a link that opens this app.
  const handleSendLink = async () => {
    const cleanEmail = email.trim().toLowerCase()
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return setError(t('Please enter a valid email.'))

    setLoading(true)
    try {
      const captchaToken = await humanCheck()
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: Linking.createURL('reset-password'),
        ...(captchaToken ? { captchaToken } : {}),
      })
      if (resetError) throw resetError
      setResetStep('sent')
      setNotice(t('Check your email and tap the link on this phone.'))
    } catch (err) {
      await logError('LoginScreen_sendResetLink', err)
      setError(t(err.message) || t('Could not send the email. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  // Step 3: save the new password, then sign in again with it.
  const handleResetPassword = async () => {
    setError(null)
    if (!passwordOk(password)) return setError(t(PASSWORD_RULE))

    setLoading(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
      Alert.alert(t('Password updated'), t('You can now sign in with your new password.'))
      switchMode('signin')
    } catch (err) {
      await logError('LoginScreen_resetPassword', err)
      setError(t(err.message) || t('Could not save your new password. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  // Google or Apple (utils/social-auth.js); each button shows once its provider is on in Supabase.
  const [social, setSocial] = useState({ google: false, apple: false })
  useEffect(() => { socialProviders().then(setSocial) }, [])
  const handleSocial = (which) => async () => {
    setError(null)
    setLoading(true)
    try {
      const user = await (which === 'apple' ? signInWithApple() : signInWithGoogle())
      if (user) await onLogin(user.email, user.id)
    } catch (err) {
      await logError(`LoginScreen_${which}`, err)
      setError(t(err.message) || t('Sign-in failed. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  const handleAuth = async () => {
    const cleanEmail = email.trim().toLowerCase()
    setError(null)

    if (!cleanEmail || !password) return setError(t('Please fill in your email and password.'))
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return setError(t('Please enter a valid email.'))
    // New passwords: 10 characters with letters and numbers (security audit 2026-12-02); older accounts still sign in.
    if (isSignUp && !passwordOk(password)) return setError(t(PASSWORD_RULE))

    setLoading(true)
    try {
      if (isSignUp) {
        const result = await signUp(cleanEmail, password, await humanCheck())
        if (!result.success) throw new Error(result.error)

        Alert.alert(t('Account created'), t('Check your inbox to confirm your email, then sign in.'))
        setMode('signin')
        setPassword('')
      } else {
        const result = await signIn(cleanEmail, password, await humanCheck())
        if (!result.success) throw new Error(result.error)
        await onLogin(cleanEmail, result.user.id)
      }
    } catch (err) {
      await logError('LoginScreen_auth', err, { isSignUp })
      setError(t(err.message) || t('Authentication failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Screen keyboard contentStyle={styles.content}>
      {humanCheckView}
      <View style={styles.hero}>
        <Text style={[GTYPE.heading, { color: colors.textSecondary, ...GFW('600') }]}>{t('Welcome to')}</Text>
        <Image source={LOGO} resizeMode="contain" style={styles.logo} accessibilityLabel="Skynkod" />
      </View>

      {isReset ? (
      <Card style={{ padding: SPACING.xl }}>
        <Text style={[GTYPE.subheading, { color: colors.text, marginBottom: SPACING.lg }]}>{t('Reset your password')}</Text>

        {error ? <Banner message={error} /> : null}
        {notice && !error ? <Banner tone="success" message={notice} /> : null}

        {resetStep === 'newPassword' ? (
          <Input
            label={t('New password')}
            placeholder={t(PASSWORD_HINT)}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            editable={!loading}
            onSubmitEditing={handleResetPassword}
            returnKeyType="go"
          />
        ) : (
          <Input
            label={t('Email')}
            placeholder={t('you@example.com')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            editable={!loading}
          />
        )}

        <Button
          title={resetStep === 'newPassword' ? t('Save new password') : resetStep === 'sent' ? t('Send the email again') : t('Send me a reset link')}
          onPress={resetStep === 'newPassword' ? handleResetPassword : handleSendLink}
          loading={loading}
          variant={resetStep === 'sent' ? 'secondary' : 'primary'}
          style={{ marginTop: SPACING.sm }}
        />
      </Card>
      ) : (
      <Card style={{ padding: SPACING.xl }}>
        <SegmentedControl
          value={mode}
          onChange={switchMode}
          options={[{ value: 'signin', label: t('Sign in') }, { value: 'signup', label: t('Create account') }]}
        />
        <View style={{ height: SPACING.xl }} />

        {error ? <Banner message={error} /> : null}

        <Input
          label={t('Email')}
          placeholder={t('you@example.com')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          editable={!loading}
        />
        <Input
          label={t('Password')}
          placeholder={isSignUp ? t(PASSWORD_HINT) : t('Your password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={isSignUp ? 'new-password' : 'current-password'}
          textContentType={isSignUp ? 'newPassword' : 'password'}
          editable={!loading}
          onSubmitEditing={handleAuth}
          returnKeyType="go"
        />

        <Button
          title={isSignUp ? t('Create account') : t('Sign in')}
          onPress={handleAuth}
          loading={loading}
          style={{ marginTop: SPACING.sm }}
        />
        {!isSignUp ? (
          <Pressable onPress={() => switchMode('reset')} style={{ marginTop: SPACING.lg }}>
            <Text style={[GTYPE.caption, { color: colors.primary, textAlign: 'center', ...GFW('700') }]}>{t('Forgot password?')}</Text>
          </Pressable>
        ) : null}

        {social.google || social.apple ? (
        <>
        <View style={styles.divider}>
          <View style={[styles.line, { backgroundColor: colors.border }]} />
          <Text style={[GTYPE.caption, { color: colors.muted }]}>{t('or')}</Text>
          <View style={[styles.line, { backgroundColor: colors.border }]} />
        </View>
        {social.apple ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={26} style={styles.apple} onPress={handleSocial('apple')} />
        ) : null}
        {social.google ? <Button title={t('Continue with Google')} icon="logo-google" variant="secondary" onPress={handleSocial('google')} disabled={loading} /> : null}
        </>
        ) : null}
      </Card>
      )}

      <Pressable onPress={() => switchMode(isReset || isSignUp ? 'signin' : 'signup')} style={{ marginTop: SPACING.xl }}>
        <Text style={[GTYPE.caption, { color: colors.muted, textAlign: 'center' }]}>
          {isReset ? t('Remembered it? ') : isSignUp ? t('Already have an account? ') : t('New to Skynkod? ')}
          <Text style={{ color: colors.primary, ...GFW('700') }}>{isReset || isSignUp ? t('Sign in') : t('Create one')}</Text>
        </Text>
      </Pressable>
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', paddingVertical: SPACING.xxxl },
  hero: { alignItems: 'center', marginBottom: SPACING.xxl },
  divider: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginVertical: SPACING.xl },
  apple: { height: 50, width: '100%', marginBottom: SPACING.md },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  logo: { width: 230, height: 230 * 333 / 1306, marginTop: SPACING.md },
})


// The glossy universe (Lita, 2026-10-28): same screen, in pink glass by day and deep plum at night.
export default function LoginScreen(props) {
  return <GlossyScope><LoginScreenInner {...props} /></GlossyScope>
}
