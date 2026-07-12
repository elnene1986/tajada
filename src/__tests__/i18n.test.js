// i18n reactivity + language toggle (brief 10).
//
// Locks the switchability plumbing: explicit-locale lookup, the
// Spanish-fallback contract for a missing English key, key-set parity
// between the two tables (the CI gap-catcher the brief asks for), the
// settings round-trip of both locale prefs, and English date formatting.

// In-memory FileSystem so settings.js round-trips without a device.
jest.mock('expo-file-system/legacy', () => {
  const store = {};
  return {
    documentDirectory: '/doc/',
    getInfoAsync: async (p) => ({ exists: Object.prototype.hasOwnProperty.call(store, p) }),
    readAsStringAsync: async (p) => store[p],
    writeAsStringAsync: async (p, c) => { store[p] = c; },
    moveAsync: async ({ from, to }) => { store[to] = store[from]; delete store[from]; },
    deleteAsync: async (p) => { delete store[p]; },
  };
});

import es from '../i18n/es.json';
import en from '../i18n/en.json';
import { t, tIn, setLocale, getLocale } from '../i18n';
import { getSettings, setAppLocale, setPdfLocale } from '../utils/settings';
import { formatDueDate } from '../utils/quarterlyReminders';

describe('tIn — explicit-locale lookup', () => {
  test('returns the string for the requested locale', () => {
    expect(tIn('es', 'settings.langTitle')).toBe('Idioma');
    expect(tIn('en', 'settings.langTitle')).toBe('Language');
  });

  test('fills placeholders', () => {
    expect(tIn('en', 'home.txnCount', { count: 3 })).toBe('3 transactions');
  });

  test('unknown key returns the key itself', () => {
    expect(tIn('en', 'nope.not.a.key')).toBe('nope.not.a.key');
  });

  test('a key missing from English falls back to the Spanish string, never the raw key', () => {
    const key = 'common.done';
    const saved = en[key];
    delete en[key]; // simulate a gap in the English table
    try {
      expect(tIn('en', key)).toBe(es[key]); // Spanish, not "common.done"
    } finally {
      en[key] = saved;
    }
  });
});

describe('t — active-locale lookup', () => {
  afterEach(() => setLocale('es'));

  test('follows the module-level current locale', () => {
    setLocale('es');
    expect(t('nav.settings')).toBe('Ajustes');
    setLocale('en');
    expect(t('nav.settings')).toBe(tIn('en', 'nav.settings'));
    expect(getLocale()).toBe('en');
  });

  test('junk locale normalizes to Spanish', () => {
    setLocale('fr');
    expect(getLocale()).toBe('es');
  });
});

describe('key-set parity (CI gap-catcher)', () => {
  test('en.json has exactly the same keys as es.json', () => {
    const ek = Object.keys(es);
    const nk = Object.keys(en);
    expect(ek.filter((k) => !(k in en))).toEqual([]); // missing in en
    expect(nk.filter((k) => !(k in es))).toEqual([]); // extra in en
  });

  test('placeholders match per key', () => {
    const ph = (s) => (s.match(/\{[a-zA-Z]+\}/g) || []).sort().join(',');
    Object.keys(es).forEach((k) => {
      expect([k, ph(en[k])]).toEqual([k, ph(es[k])]);
    });
  });
});

describe('settings — locale round-trip', () => {
  test('appLocale persists and reads back', async () => {
    await setAppLocale('en');
    expect((await getSettings()).appLocale).toBe('en');
    await setAppLocale('es');
    expect((await getSettings()).appLocale).toBe('es');
  });

  test('invalid appLocale falls back to the default', async () => {
    await setAppLocale('xx');
    expect((await getSettings()).appLocale).toBe('es');
  });

  test('pdfLocale persists independently; junk resets to null (follow app)', async () => {
    await setPdfLocale('en');
    expect((await getSettings()).pdfLocale).toBe('en');
    await setPdfLocale('xx');
    expect((await getSettings()).pdfLocale).toBe(null);
  });
});

describe('formatDueDate — locale-aware', () => {
  const d = new Date(2026, 8, 15); // Sep 15, 2026

  test('Spanish long form', () => {
    expect(formatDueDate(d, 'es')).toBe('15 de septiembre de 2026');
  });

  test('English short form', () => {
    expect(formatDueDate(d, 'en')).toBe('Sep 15, 2026');
  });
});
