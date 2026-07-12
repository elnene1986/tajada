// Tajada strings.
//
// Usage in screens:
//
//   import { t } from '../i18n';
//   <Text>{t('home.uploadCta')}</Text>
//   Alert.alert(t('home.deleteTitle'), t('home.deleteBody', { name: x, count: n }));
//
// `t(key, params)` looks the key up in the ACTIVE locale's table and
// fills any {placeholders} from `params`.
//
// LOCALE MODEL (brief 10). There are two tables — es.json and en.json.
// The active locale is a module-level mutable (`currentLocale`), so t()
// stays a plain function callable from non-React modules (parsers,
// categories, quarterlyReminders). React components re-render on a switch
// via the LocaleProvider in ./LocaleContext (which calls setLocale here).
// Default is 'es' — Spanish is the brand, not a localization. A key
// missing from en falls back to the SPANISH string (never the raw key),
// so a gap is graceful in production; a jest test catches gaps in CI.
//
// tIn(locale, key, params) is the explicit-locale lookup: the exported
// PDF reads through it so the document's language is independent of the
// UI's (decision log 2026-07-01).

import es from './es.json';
import en from './en.json';

var TABLES = { es: es, en: en };
export var LOCALES = ['es', 'en'];
export var DEFAULT_LOCALE = 'es';

var currentLocale = DEFAULT_LOCALE;

export function setLocale(locale) {
  currentLocale = locale === 'en' ? 'en' : 'es';
}

export function getLocale() {
  return currentLocale;
}

function fill(value, params) {
  if (!params) return value;
  Object.keys(params).forEach(function(p) {
    value = value.split('{' + p + '}').join(String(params[p]));
  });
  return value;
}

// Explicit-locale lookup. Missing key in a non-Spanish table falls back
// to the Spanish string; missing everywhere returns the key itself.
export function tIn(locale, key, params) {
  var table = TABLES[locale] || es;
  var value = table[key];
  if (value == null && locale !== 'es') value = es[key];
  if (value == null) return key;
  return fill(value, params);
}

export function t(key, params) {
  return tIn(currentLocale, key, params);
}

export default { t: t, tIn: tIn, setLocale: setLocale, getLocale: getLocale };
