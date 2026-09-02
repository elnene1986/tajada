// Facts about categories that change what a transaction is WORTH.
//
// Deliberately separate from src/utils/categories.js: that module imports
// t() to localize labels, and the deduction math must not drag i18n (or
// anything else) into what is supposed to be a pure, synchronous chain —
// see the header of src/utils/deductions.js.
//
// Category KEYS are stable and never translated, so a facts table keyed by
// them needs no i18n at all. Zero imports. Keep it that way.
//
// If you add a category to categories.js, decide here whether it belongs in
// one of these three tables. Silence is a decision too: absent means
// "ordinary, fully deductible, not an asset".

// Purchases that are ASSETS, not same-year expenses. A camera or a laptop
// over the de-minimis threshold is Form 4562 / Section 179 territory: it
// only reduces this year's tax in full if the preparer makes that election;
// otherwise it depreciates over several years.
//
// Tajada MARKS these; it never makes the election. The counter still counts
// them — the user did buy the thing for the business — but every total
// reports the asset portion separately so the UI can say so out loud, and
// the PDF can hand the preparer a distinct "posible equipo a depreciar"
// block instead of burying it in a regular line.
export var ASSET_CATEGORY_KEYS = ['equipment'];

export function isAssetCategory(key) {
  return ASSET_CATEGORY_KEYS.indexOf(key) !== -1;
}

// Categories where one charge is partly business and partly personal — the
// phone bill, the internet. A yes/no answer forces the user to lie, so these
// carry a businessPct and the review screen asks for it.
//
// NOTE: home_studio is deliberately NOT here. The home-office deduction is
// computed separately in Resumen from square footage; adding a percentage on
// top would apply two reductions to the same expense.
export var MIXED_USE_CATEGORY_KEYS = ['utilities'];

export function isMixedUseCategory(key) {
  return MIXED_USE_CATEGORY_KEYS.indexOf(key) !== -1;
}

// The business share assumed before the user says otherwise. 100 for an
// ordinary expense; a mixed-use category starts at half rather than
// pretending the whole phone bill is deductible.
export function defaultBusinessPct(key) {
  return isMixedUseCategory(key) ? 50 : 100;
}

// Statutory caps the IRS applies AFTER the business share. Business meals
// are 50% deductible: a $200 dinner that was 75% business is $150 of
// business spend, of which $75 is deductible — not $100. That ordering is
// enforced and tested in src/utils/deductibleAmount.js.
//
// Anything absent from this table is uncapped (rate 1).
export var STATUTORY_DEDUCTIBLE_RATE = { meals: 0.5 };

export function statutoryRateFor(key) {
  var r = STATUTORY_DEDUCTIBLE_RATE[key];
  return (typeof r === 'number' && r > 0 && r <= 1) ? r : 1;
}
