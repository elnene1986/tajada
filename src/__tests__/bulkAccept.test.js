import { isHighConfidencePending, pendingHighConfidence, applyHighConfidence, HIGH_CONFIDENCE } from '../utils/bulkAccept';

function row(over) {
  return Object.assign({
    id: 'r1', type: 'debit', isBusiness: true, amountCents: 5000,
    category: null, suggestedCategory: 'software_subs', suggestedConfidence: 0.92,
  }, over || {});
}

describe('isHighConfidencePending', () => {
  it('accepts an uncategorized, confidently-suggested business debit', () => {
    expect(isHighConfidencePending(row())).toBe(true);
  });

  it('skips rows the user already categorized', () => {
    expect(isHighConfidencePending(row({ category: 'promotion' }))).toBe(false);
  });

  it('skips low-confidence suggestions', () => {
    expect(isHighConfidencePending(row({ suggestedConfidence: HIGH_CONFIDENCE - 0.01 }))).toBe(false);
    expect(isHighConfidencePending(row({ suggestedConfidence: undefined }))).toBe(false);
  });

  it('skips income and anything marked personal', () => {
    expect(isHighConfidencePending(row({ type: 'credit' }))).toBe(false);
    expect(isHighConfidencePending(row({ isBusiness: false }))).toBe(false);
  });

  it('survives junk', () => {
    expect(isHighConfidencePending(null)).toBe(false);
    expect(isHighConfidencePending({})).toBe(false);
    expect(pendingHighConfidence(null)).toEqual([]);
  });
});

describe('applyHighConfidence', () => {
  it('writes the suggested category and counts what it touched', () => {
    var txns = [
      row({ id: 'a' }),
      row({ id: 'b', suggestedCategory: 'promotion' }),
      row({ id: 'c', category: 'equipment' }),        // already done
      row({ id: 'd', suggestedConfidence: 0.5 }),     // not confident
    ];
    var r = applyHighConfidence(txns);
    expect(r.count).toBe(2);
    expect(r.transactions[0].category).toBe('software_subs');
    expect(r.transactions[1].category).toBe('promotion');
    expect(r.transactions[2].category).toBe('equipment');
    expect(r.transactions[3].category).toBe(null);
  });

  it('never flips isBusiness', () => {
    var r = applyHighConfidence([row(), row({ id: 'x', isBusiness: false })]);
    expect(r.transactions[0].isBusiness).toBe(true);
    expect(r.transactions[1].isBusiness).toBe(false);
  });

  it('stamps the category default business share', () => {
    var r = applyHighConfidence([
      row({ suggestedCategory: 'utilities' }),
      row({ id: 'b', suggestedCategory: 'software_subs' }),
    ]);
    expect(r.transactions[0].businessPct).toBe(50);   // mixed-use
    expect(r.transactions[1].businessPct).toBe(100);
  });

  it('is exactly reversible — the input array is never mutated', () => {
    var txns = [row(), row({ id: 'b' })];
    var snapshot = JSON.parse(JSON.stringify(txns));
    var r = applyHighConfidence(txns);
    expect(r.transactions).not.toBe(txns);
    expect(txns).toEqual(snapshot);          // caller's undo copy stays valid
    expect(r.transactions[0]).not.toBe(txns[0]);
  });

  it('returns the original array and count 0 when there is nothing to do', () => {
    var txns = [row({ category: 'promotion' })];
    var r = applyHighConfidence(txns);
    expect(r.count).toBe(0);
    expect(r.transactions).toBe(txns);
  });

  it('is idempotent — running twice changes nothing the second time', () => {
    var first = applyHighConfidence([row(), row({ id: 'b' })]);
    var second = applyHighConfidence(first.transactions);
    expect(second.count).toBe(0);
  });
});
