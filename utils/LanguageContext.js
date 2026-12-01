import React, { createContext, useContext, useState, useEffect } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { getLocales } from 'expo-localization'
import { translate, SUPPORTED_LANGUAGES, setCurrentLanguage } from './i18n'
import { logError } from './errorLogger'

// The reminders already planned are written in a language: plan them again in the new one (bug hunt 2026-12-01).
const resyncReminders = async () => {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem('skynkod_user')) || 'null')
    if (saved?.userId) await require('./notifications').syncSmartReminders(saved.userId)
  } catch (error) {
    logError('LanguageContext_resyncReminders', error, {}, 'warn')
  }
}

const LanguageContext = createContext()

// The phone's language if we support it, English otherwise.
const deviceLanguage = () => {
  try {
    const code = getLocales()[0]?.languageCode
    return SUPPORTED_LANGUAGES.includes(code) ? code : 'en'
  } catch {
    return 'en'
  }
}

export const LanguageProvider = ({ children }) => {
  const [language, setLanguage] = useState(deviceLanguage)
  // Product names follow the app's language (2026-12-01).
  useEffect(() => { setCurrentLanguage(language) }, [language])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    initializeLanguage()
  }, [])

  // A language picked in Settings wins over the phone's language.
  const initializeLanguage = async () => {
    try {
      const saved = await AsyncStorage.getItem('skynkod_language')
      setLanguage(SUPPORTED_LANGUAGES.includes(saved) ? saved : deviceLanguage())
    } catch (error) {
      await logError('LanguageContext_initializeLanguage', error, {}, 'error')
    } finally {
      setLoading(false)
    }
  }

  const setLanguageAsync = async (lang) => {
    // A language the app isn't translated into yet is never switched on.
    if (!SUPPORTED_LANGUAGES.includes(lang)) return
    try {
      setLanguage(lang)
      await AsyncStorage.setItem('skynkod_language', lang)
      resyncReminders()
    } catch (error) {
      await logError('LanguageContext_setLanguage', error, { lang }, 'error')
    }
  }

  // Back to following the phone's language.
  const useDeviceLanguage = async () => {
    try {
      setLanguage(deviceLanguage())
      await AsyncStorage.removeItem('skynkod_language')
      resyncReminders()
    } catch (error) {
      await logError('LanguageContext_useDeviceLanguage', error, {}, 'error')
    }
  }

  const t = (text, vars) => translate(language, text, vars)

  return (
    <LanguageContext.Provider value={{ language, setLanguage: setLanguageAsync, useDeviceLanguage, t, loading }}>
      {children}
    </LanguageContext.Provider>
  )
}

export const useLanguage = () => {
  const context = useContext(LanguageContext)
  if (!context) {
    throw new Error('useLanguage must be used within LanguageProvider')
  }
  return context
}

// Shortcut for screens that only need t().
export const useT = () => useLanguage().t
