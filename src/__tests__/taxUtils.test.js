// Tax-math tests — the figures that drive the "what do I owe?" features.
// These caught real edge cases during the build (SS wage-base cap, the
// half-SE deduction, the year-boundary on quarterly dates) and lock them.

import { estimateTaxes, fractionToPct, DEFAULT_FED_RATE } from '../utils/taxEstimate';
import { TAX_YEAR, SS_WAGE_BASE_CENTS, FED_RATE_PRESETS } from '../utils/taxConstants2026';
import { deductionCents, MAX_DEDUCTION_CENTS } from '../utils/homeOffice';
import { total1099Cents, reconcile } from '../utils/reconcile1099';
import { upcomingDueDates, formatDueDate, quarterlyDueDates, shiftForWeekend, taxYearForDue } from '../utils/quarterlyReminders';
import { safeHarborAnnualCents, perQuarterCents, quotaAfterPaid, paidForQuarter, paidTotal } from '../utils/estimatedPayments';

describe('estimateTaxes', () => {
  test('hand-computed case: $24,000 net at 12% federal', () => {
    const e = estimateTaxes(2400000, 0.12);
    expect(e.seTaxCents).toBe(339110);
    expect(e.fedTaxCents).toBe(267653);
    expect(e.totalCents).toBe(606763);
    expect(fractionToPct(e.fraction)).toBe(25);
  });

  test('zero / negative net → all zeros', () => {
    expect(estimateTaxes(0, 0.12).totalCents).toBe(0);
    expect(estimateTaxes(-50000, 0.22).totalCents).toBe(0);
  });

  test('Social Security portion stops at the wage-base cap', () => {
    // $300k net: SS portion capped at the wage base; Medicare on full base.
    // Uses the constant so it survives the annual wage-base bump.
    const e = estimateTaxes(30000000, 0.24);
    expect(e.seTaxCents).toBe(Math.round(SS_WAGE_BASE_CENTS * 0.124) + Math.round(Math.round(30000000 * 0.9235) * 0.029));
  });

  test('all outputs are integer cents', () => {
    const e = estimateTaxes(1234567, 0.22);
    ['seTaxCents', 'fedTaxCents', 'totalCents'].forEach(k => {
      expect(Number.isInteger(e[k])).toBe(true);
    });
  });

  test('defaults the federal rate when omitted', () => {
    expect(estimateTaxes(2400000).fedRate).toBe(DEFAULT_FED_RATE);
  });
});

describe('homeOffice.deductionCents', () => {
  test('simplified method = $5/sqft', () => {
    expect(deductionCents(100)).toBe(50000);
    expect(deductionCents(250)).toBe(125000);
  });
  test('caps at 300 sqft / $1,500', () => {
    expect(deductionCents(300)).toBe(MAX_DEDUCTION_CENTS);
    expect(deductionCents(400)).toBe(MAX_DEDUCTION_CENTS);
  });
  test('floors fractional sqft, guards junk', () => {
    expect(deductionCents(150.9)).toBe(75000);
    expect(deductionCents(0)).toBe(0);
    expect(deductionCents(-50)).toBe(0);
    expect(deductionCents('abc')).toBe(0);
  });
});

describe('1099-K reconcile', () => {
  const entries = [{ grossCents: 1000000 }, { grossCents: 550000 }];
  test('totals the gross', () => {
    expect(total1099Cents(entries)).toBe(1550000);
    expect(total1099Cents([])).toBe(0);
  });
  test('covered when recorded ≥ gross', () => {
    const r = reconcile(1576633, entries);
    expect(r.covered).toBe(true);
    expect(r.deltaCents).toBe(26633);
  });
  test('shortfall when recorded < gross', () => {
    const r = reconcile(1400000, entries);
    expect(r.covered).toBe(false);
    expect(r.deltaCents).toBe(-150000);
  });
});

describe('quarterly due dates', () => {
  test('mid-year surfaces the next four installments', () => {
    const u = upcomingDueDates(new Date(2026, 5, 29)); // Jun 29 2026
    expect(u).toHaveLength(4);
    expect(formatDueDate(u[0].date)).toBe('15 de septiembre de 2026');
    expect(formatDueDate(u[1].date)).toBe('15 de enero de 2027');
  });
  test('December correctly spans into next January (Q4)', () => {
    const u = upcomingDueDates(new Date(2026, 11, 20)); // Dec 20 2026
    expect(formatDueDate(u[0].date)).toBe('15 de enero de 2027');
    expect(formatDueDate(u[1].date)).toBe('15 de abril de 2027');
  });
});

describe('taxConstants2026', () => {
  test('IRS/SSA-verified 2026 figures', () => {
    expect(TAX_YEAR).toBe(2026);
    expect(SS_WAGE_BASE_CENTS).toBe(18450000); // $184,500
    expect(FED_RATE_PRESETS).toEqual([0.10, 0.12, 0.22, 0.24]);
  });
});

describe('safe harbor (estimatedPayments)', () => {
  test('caps the annual target at 100% of last year when that is smaller', () => {
    expect(safeHarborAnnualCents(600000, 400000)).toBe(400000); // min path
  });
  test('uses the current estimate when last year is larger or unset', () => {
    expect(safeHarborAnnualCents(600000, 900000)).toBe(600000);
    expect(safeHarborAnnualCents(600000, null)).toBe(600000);
    expect(safeHarborAnnualCents(600000, 0)).toBe(600000);
  });
  test('non-positive estimate → 0', () => {
    expect(safeHarborAnnualCents(0, 400000)).toBe(0);
    expect(safeHarborAnnualCents(-100, null)).toBe(0);
  });
});

describe('paid subtraction (estimatedPayments)', () => {
  const payments = [
    { taxYear: 2026, quarter: 1, amountCents: 100000 },
    { taxYear: 2026, quarter: 1, amountCents: 50000 },
    { taxYear: 2026, quarter: 2, amountCents: 30000 },
    { taxYear: 2025, quarter: 1, amountCents: 999999 },
  ];
  test('perQuarterCents splits the annual target evenly', () => {
    expect(perQuarterCents(400000)).toBe(100000);
    expect(perQuarterCents(0)).toBe(0);
  });
  test('paidForQuarter sums only that tax-year + quarter', () => {
    expect(paidForQuarter(payments, 2026, 1)).toBe(150000);
    expect(paidForQuarter(payments, 2026, 2)).toBe(30000);
    expect(paidForQuarter(payments, 2026, 3)).toBe(0);
  });
  test('paidTotal sums the whole tax year', () => {
    expect(paidTotal(payments, 2026)).toBe(180000);
    expect(paidTotal(payments, 2025)).toBe(999999);
  });
  test('quotaAfterPaid subtracts what was paid, floored at 0', () => {
    expect(quotaAfterPaid(100000, 40000)).toBe(60000);
    expect(quotaAfterPaid(100000, 150000)).toBe(0);
    expect(quotaAfterPaid(100000, 0)).toBe(100000);
  });
});

describe('due-date weekend/holiday shift', () => {
  test('Saturday shifts to Monday', () => {
    const sat = new Date(2028, 3, 15); // Apr 15 2028 = Saturday
    expect(sat.getDay()).toBe(6);
    const shifted = shiftForWeekend(sat);
    expect(shifted.getDay()).toBe(1);
    expect(shifted.getDate()).toBe(17);
  });
  test('Sunday shifts to Monday', () => {
    const sun = new Date(2029, 3, 15); // Apr 15 2029 = Sunday
    expect(sun.getDay()).toBe(0);
    expect(shiftForWeekend(sun).getDate()).toBe(16);
  });
  test('weekday is unchanged; a holiday on that day pushes forward', () => {
    const wed = new Date(2026, 3, 15); // Apr 15 2026 = Wednesday (weekday)
    expect(shiftForWeekend(wed).getDate()).toBe(15);
    expect(shiftForWeekend(wed, ['2026-04-15']).getDate()).toBe(16);
  });
  test('does not mutate the input date', () => {
    const sat = new Date(2028, 3, 15);
    shiftForWeekend(sat);
    expect(sat.getDate()).toBe(15);
  });
  test('taxYearForDue: Q4 (January) belongs to the prior tax year', () => {
    const dues = quarterlyDueDates(2026);
    expect(taxYearForDue(dues[0])).toBe(2026); // Q1, Apr 2026
    expect(taxYearForDue(dues[3])).toBe(2026); // Q4, Jan 2027 → tax year 2026
  });
});
