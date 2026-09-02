// Creator-specific Schedule C-aligned categories.
//
// Income categories apply to credit-type transactions (money in).
// Expense categories apply to debit-type transactions (money out).
//
// `key` is the stable id — used by rules, storage, and defaults, and is
// NEVER translated. `label` and the `schedC` hint are looked up through
// t()/tIn() AT CALL TIME, not at module load, so they follow the active
// language (brief 10). The Schedule C line numbers stay constant across
// languages; only the descriptions differ, since the IRS form is English.
// In the English PDF the category names ARE their natural English form
// (from en.json) — there's no separate Spanish gloss to drop.

import { t, tIn, getLocale } from '../i18n';

var INCOME_KEYS = [
  'platform_payouts', 'tips_donations', 'sponsorships',
  'merch_sales', 'licensing', 'other_income',
];
var EXPENSE_KEYS = [
  'platform_fees', 'content_prod', 'software_subs', 'equipment',
  'home_studio', 'utilities', 'travel_shoots', 'meals', 'promotion',
  'pro_services', 'other_expense',
];

// Build one { key, label, schedC } entry, localized to `locale`.
function entry(locale, key) {
  return {
    key: key,
    label: tIn(locale, 'category.' + key),
    schedC: tIn(locale, 'category.' + key + '.schedC'),
  };
}

// The category lists for a type, localized to the given locale (defaults
// to the active one). Returns fresh objects each call so labels never go
// stale after a language switch.
export function categoriesForTypeIn(locale, type) {
  var keys = type === 'credit' ? INCOME_KEYS : EXPENSE_KEYS;
  return keys.map(function(k) { return entry(locale, k); });
}

export function categoriesForType(type) {
  return categoriesForTypeIn(getLocale(), type);
}

// Kept for any consumer expecting the constants — now getters so the
// labels track the active locale instead of freezing at import.
export function CREATOR_INCOME_CATEGORIES() { return categoriesForType('credit'); }
export function CREATOR_EXPENSE_CATEGORIES() { return categoriesForType('debit'); }

var ALL_KEYS = INCOME_KEYS.concat(EXPENSE_KEYS);

export function categoryByKeyIn(locale, key) {
  return ALL_KEYS.indexOf(key) === -1 ? null : entry(locale, key);
}

export function categoryByKey(key) {
  return categoryByKeyIn(getLocale(), key);
}

export function categoryLabelIn(locale, key) {
  return ALL_KEYS.indexOf(key) === -1 ? tIn(locale, 'category.uncategorized') : tIn(locale, 'category.' + key);
}

export function categoryLabel(key) {
  return categoryLabelIn(getLocale(), key);
}

// Default suggestion given a transaction type. Users can override.
export function defaultCategoryKey(type) {
  return type === 'credit' ? 'platform_payouts' : 'other_expense';
}

// Short, plain-language "what belongs here / is this deductible?" tip
// for a category, shown at classification time. The educational value
// is the point: most creators leave deductions on the table because
// they don't realize ordinary purchases (ring lights, editing software,
// a co-working day pass) are ordinary-and-necessary business expenses.
// Keyed by the stable category key; returns '' if there's no tip so the
// UI can render nothing.
export function categoryTip(key) {
  if (!key) return '';
  var v = t('catTip.' + key);
  // t() returns the key itself when missing — treat that as "no tip".
  return v === 'catTip.' + key ? '' : v;
}

// Category FACTS — which categories are assets, which are mixed-use, and
// which carry a statutory cap — live in src/utils/categoryFacts.js, not here.
// That module has no i18n import, which lets the deduction math stay pure.
