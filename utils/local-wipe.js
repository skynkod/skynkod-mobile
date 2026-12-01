import AsyncStorage from '@react-native-async-storage/async-storage'
import { File, Paths } from 'expo-file-system'

// Nothing of hers stays on the phone after she signs out or deletes her account
// (security audit 2026-12-02): a shared or sold phone must not keep her health
// answers, caches, location or exports.
// Kept: the phone's own settings (language, theme, Face ID lock, analytics off).
const PERSONAL = [
  'skynkod_user', 'skynkod_skin_profile', 'skynkod_pending_signup', 'skynkod_error_logs', 'skynkod_error_outbox',
  'skynkod_location', 'skynkod_skin_weather', 'skynkod_weather_now_v2', 'skynkod_skin_forecast_v2', 'skynkod_air_quality_v1',
  'skynkod_apple_health',
]
export const isPersonalKey = (key, userId) => PERSONAL.includes(key) || key.startsWith('cache_') || (!!userId && key.includes(userId))

export const wipeLocalData = async (userId) => {
  try {
    const keys = await AsyncStorage.getAllKeys()
    const mine = keys.filter(key => isPersonalKey(key, userId))
    if (mine.length) await AsyncStorage.multiRemove(mine)
  } catch { /* best effort: signing out never fails because of this */ }
  // "A copy of my data" exports left in the cache folder.
  try {
    for (const item of Paths.cache.list()) if (/^skynkod-my-data-/.test(item.name) && item instanceof File) item.delete()
  } catch { /* nothing to remove */ }
}
