// Estimated quarterly-tax payments — brief 07.
//
// Two things live here, kept out of taxEstimate.js (which is the pure
// SE+federal math) so each stays focused:
//   1. Safe-harbor + per-quarter math (pure, unit-tested).
//   2. Mark-as-paid storage (tajada_estimated_payments.json), the record
//      a CPA actually needs at filing and that feeds the PDF table.
//
// The app NEVER moves money. "Ya lo pagué" only records that the user
// paid (amount + date); paying happens on IRS Direct Pay, link-out only.
//
// MONEY CONTRACT: integer cents throughout (see src/utils/money.js).

import * as FileSystem from 'expo-file-system/legacy';
import { writeAtomic } from './fsAtomic';

var FILE = FileSystem.documentDirectory + 'tajada_estimated_payments.json';

function uid() {
  return 'xxxxxxxx'.replace(/x/g, function() { return ((Math.random() * 16) | 0).toString(16); });
}

// ─── Safe-harbor annual target ────────────────────────────────────
//
// SCOPE / SIMPLIFICATION (documented on purpose): we implement ONLY the
// 100%-of-last-year safe harbor. The full IRS rule also lets you pay 90%
// of the CURRENT year, and requires 110% of last year when last year's
// AGI exceeded $150k. Both are out of scope for v1 — they'd need AGI and
// filing status the app deliberately doesn't collect. When the user
// enters last year's total tax, we target the SMALLER of the current-year
// estimate and 100% of last year: the smaller number is the penalty-safe
// floor a CPA would aim for, and it never asks the user to set aside more
// than the current estimate already says. With no last-year figure, we
// fall back to the current-year estimate.
export function safeHarborAnnualCents(currentEstimateCents, lastYearTaxCents) {
  var cur = (Number.isFinite(currentEstimateCents) && currentEstimateCents > 0)
    ? Math.round(currentEstimateCents) : 0;
  if (Number.isFinite(lastYearTaxCents) && lastYearTaxCents > 0) {
    return Math.min(cur, Math.round(lastYearTaxCents));
  }
  return cur;
}

// Even quarterly split of the annual target (integer cents).
export function perQuarterCents(annualCents) {
  var a = (Number.isFinite(annualCents) && annualCents > 0) ? annualCents : 0;
  return Math.round(a / 4);
}

// The next installment's set-aside AFTER crediting what's already been
// paid toward that quarter: max(0, perQuarter − paidForQuarter). This is
// how "Ya lo pagué" subtracts from the next cuota shown on Home.
export function quotaAfterPaid(perQuarterCents, paidForQuarterCents) {
  var q = (Number.isFinite(perQuarterCents) && perQuarterCents > 0) ? perQuarterCents : 0;
  var p = (Number.isFinite(paidForQuarterCents) && paidForQuarterCents > 0) ? paidForQuarterCents : 0;
  return Math.max(0, q - p);
}

// ─── Paid-payment queries (pure) ──────────────────────────────────
// Entry shape: { id, taxYear, quarter, amountCents, paidDate }.
export function paidForQuarter(payments, taxYear, quarter) {
  if (!Array.isArray(payments)) return 0;
  return payments.reduce(function(sum, p) {
    return (p && p.taxYear === taxYear && p.quarter === quarter && Number.isFinite(p.amountCents))
      ? sum + p.amountCents : sum;
  }, 0);
}

export function paidTotal(payments, taxYear) {
  if (!Array.isArray(payments)) return 0;
  return payments.reduce(function(sum, p) {
    return (p && p.taxYear === taxYear && Number.isFinite(p.amountCents))
      ? sum + p.amountCents : sum;
  }, 0);
}

// ─── Storage ──────────────────────────────────────────────────────
export async function getPayments() {
  try {
    var info = await FileSystem.getInfoAsync(FILE);
    if (!info.exists) return [];
    var parsed = JSON.parse(await FileSystem.readAsStringAsync(FILE));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

// Record a payment. entry = { taxYear, quarter, amountCents, paidDate }.
// Returns the updated list. Ignores junk amounts (<= 0).
export async function savePayment(entry) {
  var list = await getPayments();
  var amount = Math.round(Number(entry && entry.amountCents));
  if (!Number.isFinite(amount) || amount <= 0) return list;
  var record = {
    id: uid(),
    taxYear: Number(entry.taxYear),
    quarter: Number(entry.quarter),
    amountCents: amount,
    paidDate: entry.paidDate || new Date().toISOString().slice(0, 10),
  };
  var next = list.concat([record]);
  try { await writeAtomic(FILE, JSON.stringify(next)); } catch (e) { /* in-memory stands */ }
  return next;
}

export async function deletePayment(id) {
  var list = await getPayments();
  var next = list.filter(function(p) { return p && p.id !== id; });
  try { await writeAtomic(FILE, JSON.stringify(next)); } catch (e) { /* non-fatal */ }
  return next;
}
