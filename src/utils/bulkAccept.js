// Confirming the obvious ones in bulk — brief 16 §3c.
//
// The categorizer stamps a confidence on every suggestion at import
// (src/utils/categorizer.js) and, until now, nothing ever read it. Rows it
// is confident about are exactly the ones a user should not have to tap
// through one at a time; the human judgement belongs on the ambiguous ones.
//
// Two rules this must not break:
//
//   1. It only fills in a CATEGORY on rows that don't have one. It never
//      touches isBusiness, so it cannot quietly mark something a business
//      expense — the user's own classification always wins.
//
//   2. It must be exactly reversible. The caller keeps the pre-change array
//      and can put it back. That is why nothing here writes merchant rules:
//      rules are not covered by undo, so writing them would make the action
//      only half-undoable. The merchant is taught when the user touches a
//      row themselves.
//
// Pure and synchronous — no storage, no i18n. The screen owns persistence.

import { normalizeBusinessPct } from './deductibleAmount';

// A suggestion at or above this is treated as not worth a decision.
// Confidences produced by the categorizer today run 0.78–0.95.
export var HIGH_CONFIDENCE = 0.85;

export function isHighConfidencePending(tx) {
  return !!tx &&
    tx.type === 'debit' &&
    !!tx.isBusiness &&
    !tx.category &&
    !!tx.suggestedCategory &&
    typeof tx.suggestedConfidence === 'number' &&
    tx.suggestedConfidence >= HIGH_CONFIDENCE;
}

export function pendingHighConfidence(txns) {
  if (!Array.isArray(txns)) return [];
  return txns.filter(isHighConfidencePending);
}

// Returns a NEW array with the suggested category written onto every
// high-confidence pending row, plus the count changed. Returns the original
// array untouched (and count 0) when there is nothing to do, so callers can
// skip a pointless save.
export function applyHighConfidence(txns) {
  if (!Array.isArray(txns)) return { transactions: [], count: 0 };
  var count = 0;
  var out = txns.map(function(tx) {
    if (!isHighConfidencePending(tx)) return tx;
    count++;
    return Object.assign({}, tx, {
      category: tx.suggestedCategory,
      businessPct: normalizeBusinessPct(tx.businessPct, tx.suggestedCategory),
      ruleApplied: false,
    });
  });
  return count === 0 ? { transactions: txns, count: 0 } : { transactions: out, count: count };
}
