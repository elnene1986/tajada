// App settings — the small persisted prefs the Settings screen owns.
//
// Holds the small persisted prefs the Settings screen owns:
//   • effectiveRate — the tax rate the "deducciones potenciales" counter
//     uses (brief 06 / decision B3). Lives here rather than on
//     deductions.js so that module stays PURE and synchronous (it's
//     heavily unit-tested and must not reach for storage); the counter's
//     math takes the rate as an argument.
//   • themeOverride — 'system' | 'light' | 'dark' (brief 11 dark mode).
//     'system' follows the device; an explicit pick always wins.
//
// Same persistence shape as homeOffice.js / mileage.js: one small JSON
// file in documentDirectory, written atomically, tolerant of a missing
// or corrupt file (falls back to defaults).

import * as FileSystem from 'expo-file-system/legacy';
import { writeAtomic } from './fsAtomic';
import { EFFECTIVE_RATE } from './deductions';

var SETTINGS_FILE = FileSystem.documentDirectory + 'tajada_settings.json';

export var THEME_MODES = ['system', 'light', 'dark'];
var DEFAULT_THEME = 'system';

function cleanTheme(mode) {
  return THEME_MODES.indexOf(mode) === -1 ? DEFAULT_THEME : mode;
}

// Last year's total tax (integer cents), for the safe-harbor path (brief
// 07). null means "not provided" — the estimate then uses the current
// year only. Negative/junk normalizes to null.
function cleanLastYear(v) {
  return (Number.isFinite(v) && v >= 0) ? Math.round(v) : null;
}

// Read persisted settings. Never throws; unknown/invalid values fall
// back to the module defaults so a bad file can't wedge the app.
export async function getSettings() {
  try {
    var info = await FileSystem.getInfoAsync(SETTINGS_FILE);
    if (!info.exists) return { effectiveRate: EFFECTIVE_RATE, themeOverride: DEFAULT_THEME, lastYearTaxCents: null };
    var parsed = JSON.parse(await FileSystem.readAsStringAsync(SETTINGS_FILE));
    var r = Number(parsed && parsed.effectiveRate);
    return {
      effectiveRate: (isFinite(r) && r > 0 && r < 1) ? r : EFFECTIVE_RATE,
      themeOverride: cleanTheme(parsed && parsed.themeOverride),
      lastYearTaxCents: cleanLastYear(parsed && parsed.lastYearTaxCents),
    };
  } catch (e) {
    return { effectiveRate: EFFECTIVE_RATE, themeOverride: DEFAULT_THEME, lastYearTaxCents: null };
  }
}

// Persist the effective rate. Invalid input falls back to the default so
// the stored value is always a sane multiplier. Returns the saved shape.
export async function setEffectiveRate(rate) {
  var n = Number(rate);
  var clean = (isFinite(n) && n > 0 && n < 1) ? n : EFFECTIVE_RATE;
  return persist({ effectiveRate: clean });
}

// Persist the theme override ('system' | 'light' | 'dark'). Invalid input
// falls back to 'system'. Returns the saved shape.
export async function setThemeOverride(mode) {
  return persist({ themeOverride: cleanTheme(mode) });
}

// Persist last year's total tax in integer cents (safe-harbor path, brief
// 07). Pass null / a negative / junk to CLEAR it. Returns the saved shape.
export async function setLastYearTax(cents) {
  return persist({ lastYearTaxCents: cleanLastYear(cents) });
}

// Merge a patch over current settings and write atomically, so setting
// one field never clobbers the other. Writes are SERIALIZED through a
// promise queue: without it, two near-simultaneous persists (e.g. a
// TextInput committing on both onEndEditing and onBlur) each read the
// same "current" state and race the write — caught on-device 2026-07-03.
var persistQueue = Promise.resolve();
function persist(patch) {
  var run = persistQueue.then(function() { return persistNow(patch); });
  // Keep the queue alive even if a write fails.
  persistQueue = run.catch(function() {});
  return run;
}

async function persistNow(patch) {
  var current = await getSettings();
  var next = Object.assign({}, current, patch, { updatedAt: new Date().toISOString() });
  try {
    await writeAtomic(SETTINGS_FILE, JSON.stringify(next));
  } catch (e) { /* non-fatal — in-memory value stands */ }
  return next;
}
