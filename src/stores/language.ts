import { createContext, use } from 'react';
import { defaultLanguage, type Language, type Translate } from '@/localization/language';

export type { Language, Translate } from '@/localization/language';

type LanguageState = {
  language: Language;
  ready: boolean;
  setLanguage: (language: Language) => Promise<void>;
  text: Translate;
};

export const LanguageContext = createContext<LanguageState>({
  language: defaultLanguage,
  ready: true,
  setLanguage: async () => { throw new Error('LanguageProvider is required.'); },
  text: english => english,
});

export function useLanguage() {
  return use(LanguageContext);
}
