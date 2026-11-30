import React, { useState } from 'react'
import { Text, Alert, ActivityIndicator } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTheme } from '../utils/ThemeContext'
import { useLanguage } from '../utils/LanguageContext'
import { SUPPORTED_LANGUAGES } from '../utils/i18n'
import { useAuth } from '../utils/AuthContext'
import { logError } from '../utils/errorLogger'
import { deleteAccount } from '../utils/account'
import { LEAVING_REASONS, sendLeavingReason } from '../utils/privacy'
import { Screen, Card, SectionHeader, ListRow, SegmentedControl, useColors } from '../components/ui'
import { SPACING } from '../utils/theme'
import { GTYPE } from '../components/glossy'

// Only the languages the app is fully translated into (utils/i18n.js): French
// shows again once it's added there (languages come last). With one language,
// there's nothing to choose and the section stays hidden.
const LANGS = [
  { code: 'en', label: 'English', flag: '🇺🇸' },
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  // Spanish comes back once the app is translated (languages come last).
].filter(l => SUPPORTED_LANGUAGES.includes(l.code))

export default function SettingsScreen({ route, navigation }) {
  const userId = route?.params?.userId
  const colors = useColors()
  const { themeMode, setThemeMode } = useTheme()
  const { language, setLanguage, t } = useLanguage()
  const { user, logout, replayOnboarding } = useAuth()
  const [busy, setBusy] = useState(null)

  // Optional and anonymous: one tap to say why, or skip (inspired by Flo, without
  // any offer to make her stay).
  const handleDeleteAccount = () => {
    Alert.alert(t('Before you go'), t('Why are you leaving? It helps us improve. Optional and anonymous.'), [
      ...LEAVING_REASONS.map(r => ({ text: t(r.label), onPress: () => { sendLeavingReason(r.id); confirmDelete() } })),
      { text: t('Skip'), onPress: confirmDelete },
      { text: t('Cancel'), style: 'cancel' },
    ])
  }
  const confirmDelete = () => {
    Alert.alert(
      t('Delete account'),
      t('This permanently deletes your account, journal, photos, routines and chats. This cannot be undone.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Continue'),
          style: 'destructive',
          onPress: () => Alert.alert(t('Are you sure?'), t('Your data will be gone forever.'), [
            { text: t('Cancel'), style: 'cancel' },
            {
              text: t('Delete forever'),
              style: 'destructive',
              onPress: async () => {
                setBusy('delete')
                const result = await deleteAccount()
                if (!result.success) {
                  await logError('SettingsScreen_deleteAccount', new Error(result.error), { userId })
                  Alert.alert(t('Error'), t("Your account couldn't be deleted. Please try again."))
                  setBusy(null)
                  return
                }
                Alert.alert(t('Account deleted'), t('Your account and data have been deleted.'))
                try {
                  await logout()
                } catch (error) {
                  await logError('SettingsScreen_deleteAccountLogout', error, { userId }, 'warn')
                }
              },
            },
          ]),
        },
      ]
    )
  }

  return (
    <Screen back title={t('Settings')}>
      <SectionHeader title={t('Appearance')} />
      <SegmentedControl
        value={themeMode}
        onChange={setThemeMode}
        options={[
          { value: 'light', label: t('Light mode'), icon: 'sunny-outline' },
          { value: 'dark', label: t('Dark'), icon: 'moon-outline' },
          { value: 'auto', label: t('Auto'), icon: 'time-outline' },
        ]}
      />
      <Text style={[GTYPE.caption, { color: colors.muted, marginTop: SPACING.sm }]}>
        {t('Auto switches to dark mode at sunset and back at sunrise.')}
      </Text>

      {LANGS.length > 1 ? (<>
      <SectionHeader title={t('Language')} style={{ marginTop: SPACING.xxl }} />
      <Card padded={false} style={{ paddingHorizontal: SPACING.lg }}>
        {LANGS.map((lang, idx) => (
          <ListRow
            key={lang.code}
            icon={undefined}
            title={`${lang.flag}  ${lang.label}`}
            onPress={() => setLanguage(lang.code)}
            right={language === lang.code ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
            last={idx === LANGS.length - 1}
          />
        ))}
      </Card>
      </>) : null}

      <SectionHeader title={t('Data & account')} style={{ marginTop: SPACING.xxl }} />
      <Card padded={false} style={{ paddingHorizontal: SPACING.lg }}>
        <ListRow
          icon="shield-checkmark-outline"
          title={t('Privacy & data')}
          subtitle={t('Your consents and how we use your data')}
          onPress={() => navigation.navigate('Privacy')}
        />
        {__DEV__ ? (
          <ListRow
            icon="refresh-outline"
            title={t('Replay welcome screens')}
            subtitle={t('Testing only, hidden in the published app')}
            onPress={replayOnboarding}
          />
        ) : null}
        <ListRow
          icon="person-remove-outline"
          iconColor={colors.danger}
          iconBackground={colors.dangerSoft}
          title={t('Delete account')}
          subtitle={t('Permanently delete your account and data')}
          destructive
          onPress={handleDeleteAccount}
          right={busy === 'delete' ? <ActivityIndicator color={colors.danger} /> : null}
          last
        />
      </Card>

      <Text style={[GTYPE.caption, { color: colors.muted, textAlign: 'center', marginTop: SPACING.xxl }]}>
        Skynkod v1.0.0 · {t('Your skin. Your code. Decoded daily.')}
      </Text>
    </Screen>
  )
}
