// What a transaction is actually worth as a deduction.
//
// Two things stand between `amountCents` and the number the counter should
// show, and they must be applied in this order:
//
//   1. BUSINESS SHARE (businessPct). The phone bill is one charge but two
//      expenses. A yes/no answer forces the user to lie about it, so
//      mixed-use categories carry a percentage the user picks.
//
//   2. STATUTORY LIMIT. The IRS caps some categories regardless of how
//      business-y they were — business meals at 50%.
//
// Order matters and is the whole reason this module exists. A $200 client
// dinner that was 75% business is $150 of business spend, of which $75 is
// deductible. Not $100 (limit-then-share), and not $150 (share only).
//
// Integer cents throughout (see src/utils/money.js). Rounds at BOTH steps,
// deliberately: the review UI shows the business share as its own figure
// ("Deducible: $47.50 de $95.00"), so the intermediate has to be a real
// integer-cent number rather than a float carried forward. One-cent
// differences from single-step rounding are the correct trade for the
// displayed number matching the stored one.
//
// Pure and synchronous. No storage, no i18n, no native modules.

import { statutoryRateFor, defaultBusinessPct } from './categoryFacts';

// Clamp anything that arrives from storage, a parser, or an older build into
// a usable integer 0–100. Transactions written before businessPct existed
// have no field at all, and must keep counting at full value.
export function normalizeBusinessPct(value, categoryKey) {
  if (value == null) return defaultBusinessPct(categoryKey);
  var n = Number(value);
  if (!Number.isFinite(n)) return defaultBusinessPct(categoryKey);
  n = Math.round(n);
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

// The business portion of a charge, before any statutory cap. This is the
// number the review screen shows next to the percentage control.
export function businessShareCents(tx) {
  if (!tx || !Number.isFinite(tx.amountCents)) return 0;
  var pct = normalizeBusinessPct(tx.businessPct, tx.category);
  if (pct === 100) return tx.amountCents;
  return Math.round(tx.amountCents * pct / 100);
}

// The deductible value of a transaction: business share, then statutory cap.
// Callers that sum deductions must use THIS, never tx.amountCents.
export function effectiveDeductibleCents(tx) {
  if (!tx || !Number.isFinite(tx.amountCents)) return 0;
  var share = businessShareCents(tx);
  var rate = statutoryRateFor(tx && tx.category);
  if (rate === 1) return share;
  return Math.round(share * rate);
}

// The part of a charge that is NOT deductible — what the business share and
// the statutory cap together took off. Used by Resumen to explain the gap
// rather than leaving the user to subtract two numbers in their head.
export function nonDeductibleCents(tx) {
  if (!tx || !Number.isFinite(tx.amountCents)) return 0;
  return tx.amountCents - effectiveDeductibleCents(tx);
}
