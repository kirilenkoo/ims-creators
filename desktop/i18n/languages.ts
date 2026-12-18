// The same options are used on the welcome screen, in Settings and in the project menu.
export const desktopLanguages = [
  { value: 'en', title: 'English - English', short: 'EN' },
  { value: 'ru', title: 'Русский - Russian', short: 'RU' },
  { value: 'de', title: 'Deutsche - German', short: 'DE' },
  { value: 'zh', title: '简体中文 - Chinese', short: '简体中文' },
] as const;

export type DesktopLanguage = (typeof desktopLanguages)[number]['value'];

export function resolveLanguage(
  locale: string | null | undefined,
): DesktopLanguage {
  const code = locale?.toLowerCase().split(/[-_]/)[0];
  return desktopLanguages.find((lang) => lang.value === code)?.value ?? 'en';
}
