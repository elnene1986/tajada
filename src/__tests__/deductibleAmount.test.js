// The ordering rule and the asset subtotal — brief 16 §3a/§3b.

import {
  normalizeBusinessPct,
  businessShareCents,
  effectiveDeductibleCents,
  nonDeductibleCents,
} from '../utils/deductibleAmount';
import { deductionTotals, topDeductionCategories, netProfitForTaxCents } from '../utils/deductions';
import { isAssetCategory, isMixedUseCategory, defaultBusinessPct, statutoryRateFor } from '../utils/categoryFacts';

function tx(category, amountCents, businessPct) {
  var t = { type: 'debit', isBusiness: true, category: category, amountCents: amountCents,
            date: '2026-03-01', description: category + amountCents };
  if (businessPct != null) t.businessPct = businessPct;
  return t;
}
function session(transactions) { return { id: 's', transactions: transactions }; }

describe('normalizeBusinessPct', () => {
  it('defaults to 100 for an ordinary category and 50 for mixed-use', () => {
    expect(normalizeBusinessPct(undefined, 'software_subs')).toBe(100);
    expect(normalizeBusinessPct(null, 'software_subs')).toBe(100);
    expect(normalizeBusinessPct(undefined, 'utilities')).toBe(50);
  });

  it('clamps out-of-range and non-numeric input', () => {
    expect(normalizeBusinessPct(-20, 'software_subs')).toBe(0);
    expect(normalizeBusinessPct(140, 'software_subs')).toBe(100);
    expect(normalizeBusinessPct('75', 'software_subs')).toBe(75);
    expect(normalizeBusinessPct(66.6, 'software_subs')).toBe(67);
    expect(normalizeBusinessPct('abc', 'software_subs')).toBe(100);
    expect(normalizeBusinessPct(NaN, 'utilities')).toBe(50);
  });
});

describe('effectiveDeductibleCents — share first, then statutory cap', () => {
  it('is the full amount for an ordinary, fully-business expense', () => {
    expect(effectiveDeductibleCents(tx('software_subs', 5999))).toBe(5999);
  });

  it('applies the business share', () => {
    expect(effectiveDeductibleCents(tx('utilities', 9500, 25))).toBe(2375);
    expect(effectiveDeductibleCents(tx('utilities', 9500, 100))).toBe(9500);
    expect(effectiveDeductibleCents(tx('utilities', 9500, 0))).toBe(0);
  });

  it('defaults an unset mixed-use charge to half, not the whole bill', () => {
    expect(effectiveDeductibleCents(tx('utilities', 9500))).toBe(4750);
  });

  it('applies the meals cap on top of the business share, IN THAT ORDER', () => {
    // $200 dinner, 75% business => $150 of business spend => $75 deductible.
    // Cap-then-share would give $100; share-only would give $150. Both wrong.
    expect(effectiveDeductibleCents(tx('meals', 20000, 75))).toBe(7500);
    expect(businessShareCents(tx('meals', 20000, 75))).toBe(15000);
  });

  it('caps a fully-business meal at half', () => {
    expect(effectiveDeductibleCents(tx('meals', 8640))).toBe(4320);
  });

  it('returns integer cents, never a float', () => {
    var v = effectiveDeductibleCents(tx('meals', 3333, 33));
    expect(Number.isInteger(v)).toBe(true);
    expect(v).toBe(550); // 3333*0.33 = 1100 (rounded), then half = 550
  });

  it('survives malformed input', () => {
    expect(effectiveDeductibleCents(null)).toBe(0);
    expect(effectiveDeductibleCents({})).toBe(0);
    expect(effectiveDeductibleCents({ amountCents: NaN })).toBe(0);
  });

  it('nonDeductibleCents is the remainder', () => {
    var t = tx('meals', 20000, 75);
    expect(nonDeductibleCents(t)).toBe(20000 - 7500);
  });
});

describe('category facts', () => {
  it('flags equipment as an asset and utilities as mixed-use', () => {
    expect(isAssetCategory('equipment')).toBe(true);
    expect(isAssetCategory('software_subs')).toBe(false);
    expect(isMixedUseCategory('utilities')).toBe(true);
    // home_studio is intentionally excluded — Resumen already prorates it.
    expect(isMixedUseCategory('home_studio')).toBe(false);
    expect(defaultBusinessPct('utilities')).toBe(50);
    expect(defaultBusinessPct('equipment')).toBe(100);
    expect(statutoryRateFor('meals')).toBe(0.5);
    expect(statutoryRateFor('promotion')).toBe(1);
    expect(statutoryRateFor(undefined)).toBe(1);
  });
});

describe('totals route through the helper', () => {
  it('deductionTotals counts the deductible value, not the charge', () => {
    var r = deductionTotals([session([
      tx('software_subs', 5999),
      tx('utilities', 9500, 25),   // 2375
      tx('meals', 8640),           // 4320
    ])], 0.22);
    expect(r.deductionsCents).toBe(5999 + 2375 + 4320);
    expect(r.estimatedSavingsCents).toBe(Math.round((5999 + 2375 + 4320) * 0.22));
  });

  it('reports the asset slice separately without excluding it', () => {
    var r = deductionTotals([session([
      tx('software_subs', 5000),
      tx('equipment', 109900),
    ])]);
    expect(r.deductionsCents).toBe(114900);
    expect(r.assetSubtotalCents).toBe(109900);
  });

  it('assetSubtotalCents is zero when nothing is an asset', () => {
    expect(deductionTotals([session([tx('software_subs', 5000)])]).assetSubtotalCents).toBe(0);
  });

  it('topDeductionCategories reports deductible values', () => {
    var r = topDeductionCategories([session([
      tx('meals', 10000),          // 5000 after the cap
      tx('software_subs', 6000),
    ])], 3);
    expect(r).toEqual([
      { category: 'software_subs', deductionsCents: 6000 },
      { category: 'meals', deductionsCents: 5000 },
    ]);
  });

  it('netProfitForTaxCents reduces profit by the deductible amount only', () => {
    var income = { type: 'credit', isBusiness: true, amountCents: 100000, date: '2026-03-01', description: 'payout' };
    // A $100 fully-business meal is only $50 of deduction, so profit is $950.
    expect(netProfitForTaxCents([session([income, tx('meals', 10000)])])).toBe(95000);
  });

  it('legacy rows with no businessPct still count in full', () => {
    var legacy = { type: 'debit', isBusiness: true, category: 'software_subs',
                   amountCents: 4200, date: '2026-01-01', description: 'legacy row' };
    expect(deductionTotals([session([legacy])]).deductionsCents).toBe(4200);
  });
});
