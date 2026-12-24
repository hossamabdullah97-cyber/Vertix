import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockKept = new Map<string, string>();
const mockReload = jest.fn(async () => undefined);
const mockPhone = { isRTL: false, allowRTL: jest.fn(), forceRTL: jest.fn() };
let mockPhoneLang = 'en';
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => mockKept.get(k) ?? null,
  setItem: async (k: string, v: string) => void mockKept.set(k, v),
  removeItem: async (k: string) => void mockKept.delete(k),
  multiSet: async (all: [string, string][]) => all.forEach(([k, v]) => mockKept.set(k, v)),
}));
jest.mock('react-native', () => ({ I18nManager: mockPhone, Platform: { OS: 'android' }, TurboModuleRegistry: { get: () => null }, NativeModules: {} }));
jest.mock('expo', () => ({ reloadAppAsync: mockReload }));
jest.mock('expo-updates', () => ({ isEnabled: false }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: mockPhoneLang }] }));

/** The app as it starts: a phone reads the direction then, and never after. */
const start = () => {
  let app!: typeof import('./i18n');
  jest.isolateModules(() => {
    app = require('./i18n');
  });
  return app;
};
const asked = () => mockPhone.forceRTL.mock.calls.at(-1)?.[0];

describe('the direction of the app', () => {
  beforeEach(() => {
    mockKept.clear();
    jest.clearAllMocks();
    mockPhone.isRTL = false;
    mockPhoneLang = 'en';
    // What a restart that never comes is waited for.
    jest.spyOn(global, 'setTimeout').mockImplementation(((f: () => void) => (f(), 0)) as never);
  });

  it('leaves a start in the right direction alone', async () => {
    await start().startI18n();
    expect(mockReload).not.toHaveBeenCalled();
    expect(asked()).toBe(false);
  });

  it('starts again by itself for a first start in Arabic, once', async () => {
    mockPhoneLang = 'ar';
    await start().startI18n();
    expect(asked()).toBe(true);
    expect(mockReload).toHaveBeenCalledTimes(1);
    // Still the other way round: shown as it is, not started again for ever.
    await start().startI18n();
    expect(mockReload).toHaveBeenCalledTimes(1);
    // Turned: a later change may start again.
    mockPhone.isRTL = true;
    await start().startI18n();
    expect(mockKept.has('vertex_turned_for')).toBe(false);
  });

  it('starts again when the language changes, and comes back once', async () => {
    const app = start();
    await app.startI18n();
    mockReload.mockImplementationOnce(async () => {
      // As kept when the new start takes over.
      expect(mockKept.get('vertex_locale')).toBe('ar');
      expect(mockKept.get('vertex_come_back')).toBe('/more');
      expect(app.currentLang()).toBe('en');
    });
    // The restart did not come: the words change, and the person is told to close the app.
    expect(await app.setLang('ar', '/more')).toBe(false);
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(app.currentLang()).toBe('ar');
    expect(await app.comeBack()).toBeNull();
    mockKept.set('vertex_come_back', '/more');
    expect(await app.comeBack()).toBe('/more');
    expect(await app.comeBack()).toBeNull();
  });

  it('turns an English app left to right on a phone set to Arabic', async () => {
    mockPhone.isRTL = true;
    mockPhoneLang = 'ar';
    const app = start();
    await app.startI18n();
    await app.setLang('en');
    expect(mockPhone.allowRTL.mock.calls.at(-1)?.[0]).toBe(false);
    expect(asked()).toBe(false);
    expect(mockReload).toHaveBeenCalledTimes(1);
  });
});
