import { describe, expect, it, vi } from 'vitest';
import { AssetIcons } from '~ims-app-base/components/Asset/asset-icons';
import { registerChineseIconTitles } from './assetIconTitles';
import { resolveLanguage } from './languages';
import en from './locales/en';
import zh from './locales/zh';
import { MainAppController } from '../electron/main-app-controller';

const mocks = vi.hoisted(() => ({
  saved: vi.fn(),
  save: vi.fn(),
  menu: vi.fn(() => () => {}),
}));
vi.mock('../electron/storage', () => ({
  storageGetKey: mocks.saved,
  storageSetKey: mocks.save,
}));
vi.mock('electron-context-menu', () => ({ default: mocks.menu }));
vi.mock('electron', () => ({ app: { getLocale: () => 'zh-Hans-CN' } }));

function messages(tree: object, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const name = prefix + key;
    if (typeof value === 'string') result[name] = value;
    else Object.assign(result, messages(value, name + '.'));
  }
  return result;
}

describe('Simplified Chinese desktop locale', () => {
  it('covers every English message and preserves interpolation parameters', () => {
    const english = messages(en);
    const chinese = messages(zh);
    expect(Object.keys(chinese).sort()).toEqual(Object.keys(english).sort());
    const parameters = (s: string) => (s.match(/\{[^}]*\}/g) ?? []).sort();
    for (const [key, source] of Object.entries(english)) {
      expect(chinese[key].trim(), key).not.toBe('');
      expect(parameters(chinese[key]), key).toEqual(parameters(source));
    }
    expect(zh.localeName).toBe('zh');
  });

  it('normalizes OS language codes and preserves the fallback', () => {
    for (const code of ['zh', 'zh-CN', 'zh-Hans', 'ZH_cn']) {
      expect(resolveLanguage(code)).toBe('zh');
    }
    expect(resolveLanguage('fr-FR')).toBe('en');
    expect(resolveLanguage('de-DE')).toBe('de');
    expect(resolveLanguage('ru')).toBe('ru');
  });

  it('uses the OS default only when no user choice is stored', async () => {
    mocks.saved
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('en')
      .mockResolvedValueOnce('zh');
    const controller = new MainAppController();
    await controller.init();
    expect(controller.getLanguage()).toBe('zh');
    expect(mocks.menu).toHaveBeenCalledWith(
      expect.objectContaining({
        labels: expect.objectContaining({
          copy: '复制',
          paste: '粘贴',
          inspect: '检查元素',
        }),
      }),
    );
    await controller.init();
    expect(controller.getLanguage()).toBe('en');
    await controller.setLanguage('zh');
    expect(mocks.save).toHaveBeenCalledWith('lang', 'zh');
    const restarted = new MainAppController();
    await restarted.init();
    expect(restarted.getLanguage()).toBe('zh');
  });

  it('registers one Chinese title per asset icon without losing existing translations', () => {
    registerChineseIconTitles();
    registerChineseIconTitles();
    for (const icon of AssetIcons) {
      expect(icon.title, icon.name).toContain('|en:');
      expect(icon.title.match(/\|zh:/g), icon.name).toHaveLength(1);
    }
  });
});
