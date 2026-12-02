import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultLanguage, isLanguage, type Language } from '@/localization/language';

const languageKey = 'myrabbit.language.v1';
let pendingSave = Promise.resolve();

export async function loadLanguage(): Promise<Language> {
  const value = await AsyncStorage.getItem(languageKey);
  return isLanguage(value) ? value : defaultLanguage;
}

export function saveLanguage(language: Language): Promise<void> {
  const save = pendingSave.then(() => AsyncStorage.setItem(languageKey, language));
  pendingSave = save.catch(() => {});
  return save;
}
