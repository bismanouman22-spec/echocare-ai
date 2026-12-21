export interface LanguageOption {
  code: string
  name: string
  native: string
  speech: boolean
  rtl?: boolean
}

// Mirrors the backend seed (backend/app/languages.py). The live list is loaded from /api/languages.
export const DEFAULT_LANGUAGES: LanguageOption[] = [
  { code: 'ur-PK', name: 'Urdu', native: 'اردو', speech: true, rtl: true },
  { code: 'hi-IN', name: 'Hindi', native: 'हिन्दी', speech: true, rtl: false },
  { code: 'ar-SA', name: 'Arabic', native: 'العربية', speech: true, rtl: true },
  { code: 'bn-IN', name: 'Bengali', native: 'বাংলা', speech: true, rtl: false },
  { code: 'fa-IR', name: 'Persian', native: 'فارسی', speech: true, rtl: true },
  { code: 'tr-TR', name: 'Turkish', native: 'Türkçe', speech: true, rtl: false },
  { code: 'id-ID', name: 'Indonesian', native: 'Bahasa Indonesia', speech: true, rtl: false },
  { code: 'en-US', name: 'English', native: 'English', speech: true, rtl: false },
  { code: 'fr-FR', name: 'French', native: 'Français', speech: true, rtl: false },
  { code: 'es-ES', name: 'Spanish', native: 'Español', speech: true, rtl: false },
  { code: 'pa-IN', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', speech: true, rtl: false },
  { code: 'sd-PK', name: 'Sindhi', native: 'سنڌي', speech: true, rtl: true },
  { code: 'zh-CN', name: 'Chinese', native: '中文', speech: false, rtl: false },
  { code: 'ps-AF', name: 'Pashto', native: 'پښتو', speech: true, rtl: true },
  { code: 'skr-PK', name: 'Saraiki', native: 'سرائیکی', speech: false, rtl: true },
  { code: 'bal-PK', name: 'Balochi', native: 'بلوچی', speech: false, rtl: true },
  { code: 'ks-IN', name: 'Kashmiri', native: 'کٲشُر', speech: false, rtl: true },
  { code: 'ckb-IQ', name: 'Kurdish (Sorani)', native: 'کوردی', speech: false, rtl: true },
  { code: 'ne-NP', name: 'Nepali', native: 'नेपाली', speech: true, rtl: false },
  { code: 'ta-IN', name: 'Tamil', native: 'தமிழ்', speech: true, rtl: false },
  { code: 'sw-KE', name: 'Swahili', native: 'Kiswahili', speech: true, rtl: false },
  { code: 'de-DE', name: 'German', native: 'Deutsch', speech: true, rtl: false },
  { code: 'ja-JP', name: 'Japanese', native: '日本語', speech: true, rtl: false },
  { code: 'pt-BR', name: 'Portuguese', native: 'Português', speech: true, rtl: false },
  { code: 'ru-RU', name: 'Russian', native: 'Русский', speech: true, rtl: false },
]

let activeLanguages: LanguageOption[] = DEFAULT_LANGUAGES
const listeners = new Set<() => void>()

export function getLanguages(): LanguageOption[] {
  return activeLanguages
}

export function getSpeechLanguages(): LanguageOption[] {
  return activeLanguages.filter((language) => language.speech)
}

export function setActiveLanguages(list: LanguageOption[]): void {
  if (!Array.isArray(list) || list.length === 0) return
  activeLanguages = list.map((language) => ({
    code: String(language.code),
    name: String(language.name || language.code),
    native: String(language.native || language.name || language.code),
    speech: Boolean(language.speech),
    rtl: Boolean(language.rtl),
  }))
  listeners.forEach((listener) => listener())
}

export function subscribeLanguages(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const ALIASES: Record<string, string> = {
  ur: 'ur-PK',
  en: 'en-US',
  hi: 'hi-IN',
  ar: 'ar-SA',
  bn: 'bn-IN',
  fa: 'fa-IR',
  tr: 'tr-TR',
  id: 'id-ID',
  fr: 'fr-FR',
  es: 'es-ES',
  zh: 'zh-CN',
  pa: 'pa-IN',
  sd: 'sd-PK',
  ps: 'ps-AF',
  skr: 'skr-PK',
  bal: 'bal-PK',
  ks: 'ks-IN',
  ckb: 'ckb-IQ',
  ne: 'ne-NP',
  ta: 'ta-IN',
  sw: 'sw-KE',
  de: 'de-DE',
  ja: 'ja-JP',
  pt: 'pt-BR',
  ru: 'ru-RU',
}

export function canonicalLanguage(code: string): string {
  const raw = String(code ?? '').trim()
  if (!raw) return raw
  const lower = raw.toLowerCase()
  const exact = activeLanguages.find((language) => language.code.toLowerCase() === lower)
  if (exact) return exact.code
  const byPrefix = activeLanguages.find((language) => language.code.toLowerCase().split('-')[0] === lower)
  if (byPrefix) return byPrefix.code
  const alias = ALIASES[lower]
  if (alias) return alias
  return raw
}

export function findLanguage(code: string): LanguageOption | undefined {
  const lower = String(code ?? '').trim().toLowerCase()
  if (!lower) return undefined
  return (
    activeLanguages.find((language) => language.code.toLowerCase() === lower) ??
    DEFAULT_LANGUAGES.find((language) => language.code.toLowerCase() === lower)
  )
}

export function languageName(code: string): string {
  return findLanguage(canonicalLanguage(code))?.name ?? findLanguage(code)?.name ?? code
}

export function languageNative(code: string): string {
  return findLanguage(canonicalLanguage(code))?.native ?? findLanguage(code)?.native ?? code
}

const RTL_PREFIXES = ['ur', 'ar', 'fa', 'sd', 'ps', 'skr', 'bal', 'ks', 'ckb', 'he', 'ug', 'yi', 'dv']

export function isRtl(code: string): boolean {
  const canonical = canonicalLanguage(code)
  const option = activeLanguages.find((language) => language.code === canonical) ?? findLanguage(canonical)
  if (option && typeof option.rtl === 'boolean') return option.rtl
  return RTL_PREFIXES.includes(canonical.toLowerCase().split('-')[0])
}
