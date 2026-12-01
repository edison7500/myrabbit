import { useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { defaultLanguage, type Language, type Translate } from '@/localization/language';
import { loadLanguage, saveLanguage } from '@/storage/language';
import { LanguageContext } from '@/stores/language';

export function LanguageProvider({ children }: PropsWithChildren) {
  const [language, setSavedLanguage] = useState<Language>(defaultLanguage);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadLanguage()
      .then(saved => { if (active) setSavedLanguage(saved); })
      .catch(() => {})
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (process.env.EXPO_OS === 'web' && ready) document.documentElement.lang = language;
  }, [language, ready]);

  const setLanguage = useCallback(async (next: Language) => {
    await saveLanguage(next);
    setSavedLanguage(next);
  }, []);

  const text = useCallback<Translate>((english, simplifiedChinese) =>
    language === 'zh-Hans' ? simplifiedChinese : english, [language]);
  const value = useMemo(() => ({ language, ready, setLanguage, text }), [language, ready, setLanguage, text]);

  return <LanguageContext value={value}>{children}</LanguageContext>;
}
