import type { Language } from '@/localization/language';

const han = /\p{Script=Han}/u;
let toSimplified: ((text: string) => string) | undefined;

export async function prepareAiReportText(text: string, language: Language): Promise<string | null> {
  if (language === 'en') return /[A-Za-z]/.test(text) && !han.test(text) ? text : null;
  if (!han.test(text)) return null;

  if (!toSimplified) {
    const { Converter } = await import('opencc-js/t2cn');
    toSimplified ??= Converter({ from: 't', to: 'cn' });
  }
  return toSimplified(text);
}
