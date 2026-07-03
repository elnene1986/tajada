// Per-tax-year constants — brief 07.
//
// Split out of taxEstimate.js so the annual rollover is a single-file,
// single-import change rather than a hunt through logic. Pure data, no
// dependencies, unit-tested (see taxUtils.test.js). taxEstimate.js
// imports and RE-EXPORTS these, so its public API is unchanged.
//
// ⚠️ ANNUAL ROLLOVER CHECKLIST (late December, when IRS/SSA publish):
//   1. Rename this file to taxConstants<YEAR>.js and bump TAX_YEAR.
//   2. SS_WAGE_BASE_CENTS — the new SSA Social Security wage base.
//   3. Review FED_RATE_PRESETS against the new single-filer brackets.
//   4. src/utils/mileage.js: bump DEFAULT_RATE_PER_MILE to the new IRS
//      business standard mileage rate.
//   5. Update the import in taxEstimate.js to the new filename.
//
// IRS/SSA-verified for tax year 2026.

export const TAX_YEAR = 2026;

// ─── Self-employment tax ──────────────────────────────────────────
export const SE_TAXABLE_FRACTION = 0.9235; // net earnings from self-employment
export const SS_RATE = 0.124;              // Social Security portion of SE tax
export const MEDICARE_RATE = 0.029;        // Medicare portion (no wage cap)
// 2026 SSA Social Security wage base — $184,500 (2025 was $176,100).
export const SS_WAGE_BASE_CENTS = 18450000;

// ─── Federal income tax ───────────────────────────────────────────
// Marginal-rate presets offered in the UI — the 2026 single-filer
// ordinary brackets a creator is most likely to land in. Unchanged from
// 2025 (the bracket rates themselves didn't move; only the thresholds
// inflation-adjust, which this simplified single-rate model doesn't use).
export const FED_RATE_PRESETS = [0.10, 0.12, 0.22, 0.24];
export const DEFAULT_FED_RATE = 0.12;
