export interface LanguageOption {
  code: string
  name: string
  native: string
  speech: boolean
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'ur-PK', name: 'Urdu', native: 'اردو', speech: true },
  { code: 'hi-IN', name: 'Hindi', native: 'हिन्दी', speech: true },
  { code: 'ar-SA', name: 'Arabic', native: 'العربية', speech: true },
  { code: 'bn-IN', name: 'Bengali', native: 'বাংলা', speech: true },
  { code: 'fa-IR', name: 'Persian', native: 'فارسی', speech: true },
  { code: 'tr-TR', name: 'Turkish', native: 'Türkçe', speech: true },
  { code: 'id-ID', name: 'Indonesian', native: 'Bahasa Indonesia', speech: true },
  { code: 'en-US', name: 'English', native: 'English', speech: true },
  { code: 'fr-FR', name: 'French', native: 'Français', speech: true },
  { code: 'es-ES', name: 'Spanish', native: 'Español', speech: true },
  { code: 'pa-IN', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', speech: true },
  { code: 'sd-PK', name: 'Sindhi', native: 'سنڌي', speech: true },
  { code: 'zh-CN', name: 'Chinese', native: '中文', speech: false },
]

export const TARGET_LANGUAGES = LANGUAGES

export const SPEECH_LANGUAGES = LANGUAGES.filter((language) => language.speech)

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
}

export function canonicalLanguage(code: string): string {
  return ALIASES[code] ?? code
}

export function languageName(code: string): string {
  const canonical = canonicalLanguage(code)
  return LANGUAGES.find((language) => language.code === canonical)?.name ?? code
}

export function languageNative(code: string): string {
  const canonical = canonicalLanguage(code)
  return LANGUAGES.find((language) => language.code === canonical)?.native ?? code
}

export function isRtl(code: string): boolean {
  return ['ur-PK', 'ar-SA', 'fa-IR', 'sd-PK'].includes(canonicalLanguage(code))
}