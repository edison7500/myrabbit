export const languageNames = { en: 'English', 'zh-Hans': '简体中文' } as const;

export type Language = keyof typeof languageNames;
export type Translate = (english: string, simplifiedChinese: string) => string;

export const defaultLanguage: Language = 'en';

export function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'zh-Hans';
}
