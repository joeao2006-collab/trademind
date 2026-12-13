import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en'
import zhHant from './zh-Hant'

export const SUPPORTED_LOCALES = ['zh-Hant', 'en'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

export const resources = {
  'zh-Hant': { translation: zhHant },
  en: { translation: en },
} as const

export async function initI18n(locale: Locale = 'zh-Hant') {
  if (i18n.isInitialized) {
    await i18n.changeLanguage(locale)
    return i18n
  }
  await i18n.use(initReactI18next).init({
    resources,
    lng: locale,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  })
  return i18n
}

export default i18n
