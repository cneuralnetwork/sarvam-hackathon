export const LANGUAGES = ['हिन्दी', 'ਪੰਜਾਬੀ', 'தமிழ்', 'বাংলা', 'English'];
export const MORE_LANGUAGES = ['ગુજરાતી', 'मराठी', 'తెలుగు', 'ಕನ್ನಡ', 'മലയാളം', 'ଓଡ଼ିଆ', 'অসমীয়া'];

/** What Sarvam calls each one. */
const CODES: Record<string, { code: string; name: string }> = {
  'हिन्दी': { code: 'hi-IN', name: 'Hindi' },
  'ਪੰਜਾਬੀ': { code: 'pa-IN', name: 'Punjabi' },
  'தமிழ்': { code: 'ta-IN', name: 'Tamil' },
  'বাংলা': { code: 'bn-IN', name: 'Bengali' },
  English: { code: 'en-IN', name: 'English' },
  'ગુજરાતી': { code: 'gu-IN', name: 'Gujarati' },
  'मराठी': { code: 'mr-IN', name: 'Marathi' },
  'తెలుగు': { code: 'te-IN', name: 'Telugu' },
  'ಕನ್ನಡ': { code: 'kn-IN', name: 'Kannada' },
  'മലയാളം': { code: 'ml-IN', name: 'Malayalam' },
  'ଓଡ଼ିଆ': { code: 'od-IN', name: 'Odia' },
  'অসমীয়া': { code: 'as-IN', name: 'Assamese' },
};
export const languageOf = (label?: string) => CODES[label ?? ''] ?? CODES['हिन्दी'];
export const isLanguage = (label: unknown): label is string => typeof label === 'string' && label in CODES;
