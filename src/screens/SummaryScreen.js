import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, Alert, ScrollView, Switch, TextInput, Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { getSessions, saveSession } from '../utils/storage';
import { categoryByKeyIn } from '../utils/categories';
import { effectiveDeductibleCents, normalizeBusinessPct } from '../utils/deductibleAmount';
import { isAssetCategory, statutoryRateFor } from '../utils/categoryFacts';
import { sourceLabel, sourceLabelIn } from '../parsers';
import { isUnlocked } from '../utils/unlock';
import { getMileageState, totalMiles, totalDeduction, entriesForYear } from '../utils/mileage';
import { fmtCents, centsToFixedString, dollarsToCents } from '../utils/money';
import { estimateTaxes, fractionToPct, getTaxPrefs, setFedRate, FED_RATE_PRESETS, DEFAULT_FED_RATE, TAX_YEAR } from '../utils/taxEstimate';
import { enableReminders, disableReminders, getReminderPrefs, nextDueDate, formatDueDate } from '../utils/quarterlyReminders';
import { getHomeOffice, setHomeOfficeSqft, deductionCents as homeOfficeDeduction, MAX_SQFT } from '../utils/homeOffice';
import { getPayments, paidTotal } from '../utils/estimatedPayments';
import Paywall from '../components/Paywall';
import ShareSheet from '../components/ShareSheet';
import { PREPARER_URL } from '../config/links';
import { DEMO_BUILD } from '../config/demo';
import { getSettings, setPdfLocale } from '../utils/settings';
import { useTheme } from '../theme';
import { useLocale } from '../i18n/LocaleContext';
import brand from '../brand';
// `t` is the transactions array in this screen, so the i18n helper is
// imported under the alias `tr`. `tIn` is the explicit-locale lookup the
// PDF uses so the document language stays independent of the UI (brief 10).
import { t as tr, tIn } from '../i18n';

// Money formatter — takes integer cents. Local alias kept so we don't
// have to rewrite every call site that already says fmt(x.amountCents).
var fmt = fmtCents;

// Group a list of transactions by their creator category. Returns
// an array of { key, label, schedC, total, count } sorted descending
// by total. Uncategorized rows collapse into a single bucket so the
// PDF never hides them. Labels resolve in `locale` (the PDF language),
// so the breakdown reads in the document's language, not the UI's.
function groupByCategory(transactions, locale) {
  var buckets = {};
  transactions.forEach(function(t) {
    var key = t.category || 'uncategorized';
    if (!buckets[key]) {
      var meta = categoryByKeyIn(locale, t.category);
      buckets[key] = {
        key: key,
        label: meta ? meta.label : tIn(locale, 'category.uncategorized'),
        schedC: meta ? meta.schedC : '',
        total: 0,
        count: 0,
      };
    }
    // Schedule C lines carry the DEDUCTIBLE value: business share, then any
    // statutory cap. Charged amounts stay on the transaction rows below.
    buckets[key].total += effectiveDeductibleCents(t);
    buckets[key].count += 1;
  });
  return Object.keys(buckets).map(function(k) { return buckets[k]; })
    .sort(function(a, b) { return b.total - a.total; });
}

export default function SummaryScreen({ navigation, route }) {
  var { colors } = useTheme();
  var { locale: appLocale } = useLocale();
  var s = useMemo(function() { return makeStyles(colors); }, [colors]);
  // Exported-PDF language (brief 10) — INDEPENDENT of the app language.
  // null = "follow the app"; a chip pick persists and is remembered per
  // export. The effective locale is derived below.
  var [pdfLocalePref, setPdfLocalePref] = useState(null);
  var pdfLocale = pdfLocalePref || appLocale;
  var sessionId = route.params.sessionId;
  var [session, setSession] = useState(null);

  // Paywall state. `pendingExport` remembers which export the user
  // initiated so we can re-trigger it after a successful purchase
  // without making them tap the button again.
  var [paywallOpen, setPaywallOpen] = useState(false);
  var [shareOpen, setShareOpen] = useState(false);
  var pendingExport = useRef(null);
  // Set when the user confirms the share screen. iOS can't present the
  // native share sheet while our Modal is still on screen, so we defer
  // the actual export until the Modal has fully dismissed (onDismiss on
  // iOS; a short delay on Android, which has no onDismiss).
  var pendingShare = useRef(false);

  // Mileage deduction — Schedule C Line 9. Loaded once per session
  // view, scoped to the current tax year. Surfaced both on-screen
  // and inside the exported PDF.
  var [mileage, setMileage] = useState({ miles: 0, deduction: 0, count: 0, rate: 0.70, year: new Date().getFullYear() });

  // Federal marginal rate used by the tax-set-aside estimator. Loaded
  // from the persisted preference; the user can change it via the rate
  // chips on the estimate card and the choice sticks across sessions.
  var [fedRate, setFedRateState] = useState(DEFAULT_FED_RATE);

  // Quarterly estimated-tax reminders (local notifications). `busy`
  // guards the toggle while permission/scheduling is in flight.
  var [remindersOn, setRemindersOn] = useState(false);
  var [reminderBusy, setReminderBusy] = useState(false);

  // Home-office simplified deduction. The square footage is held as a
  // string for the text input; the deduction is derived from it.
  var [homeSqft, setHomeSqft] = useState('');
  // Estimated tax payments the user has marked paid (brief 07) — rendered
  // as a table in the PDF, the record a CPA needs at filing time.
  var [payments, setPayments] = useState([]);

  useEffect(function() { load(); }, [sessionId]);
  var load = async function() {
    var all = await getSessions();
    setSession(all.find(function(x) { return x.id === sessionId; }) || null);
    try {
      var prefs = await getTaxPrefs();
      setFedRateState(prefs.fedRate);
    } catch (e) { /* non-fatal — keep the default rate */ }
    try {
      var rp = await getReminderPrefs();
      setRemindersOn(rp.enabled);
    } catch (e) { /* non-fatal — toggle stays off */ }
    try {
      var ho = await getHomeOffice();
      setHomeSqft(ho.sqft > 0 ? String(ho.sqft) : '');
    } catch (e) { /* non-fatal — input stays empty */ }
    try {
      setPayments(await getPayments());
    } catch (e) { /* non-fatal — no payments table */ }
    try {
      var cfg = await getSettings();
      setPdfLocalePref(cfg.pdfLocale); // null → follows the app language
    } catch (e) { /* non-fatal — PDF follows the app language */ }
    // Load the mileage for this session's tax year. Treat the
    // session as a single-year artifact for now; multi-year sessions
    // would need year-bucketing, which we can add when we have a
    // user who needs it.
    try {
      var st = await getMileageState();
      var year = new Date().getFullYear(); // matches taxYear used below
      var yearEntries = entriesForYear(st.entries, year);
      setMileage({
        miles: totalMiles(yearEntries),
        deduction: totalDeduction(yearEntries, st.ratePerMile),
        count: yearEntries.length,
        rate: st.ratePerMile,
        year: year,
      });
    } catch (e) { /* non-fatal */ }
  };

  // Gate helper. Pattern: every export function wraps its real body
  // in a check via this. If unlocked, run immediately. If not, stash
  // a re-run callback in pendingExport and open the paywall.
  var withUnlock = async function(action) {
    // Demo builds bypass the paywall so a reviewer can see the real
    // export. See src/config/demo.js (must be false for production).
    if (DEMO_BUILD) { action(); return; }
    var unlocked = await isUnlocked();
    if (unlocked) { action(); return; }
    pendingExport.current = action;
    setPaywallOpen(true);
  };

  var onPaywallUnlocked = function() {
    // Defer the pending export until the Paywall Modal is fully gone.
    // Same iOS constraint as the share screen: a share sheet presented
    // while a modal is still up silently no-ops. runPendingExport fires
    // from the Paywall's onDismiss (iOS) or the safety-net timeout below
    // (Android has no onDismiss; the timeout also covers iOS in the rare
    // case onDismiss doesn't fire). runPendingExport is idempotent, so
    // whichever path fires first wins and the other no-ops.
    setPaywallOpen(false);
    setTimeout(runPendingExport, Platform.OS === 'ios' ? 700 : 300);
  };

  // Called from the Paywall Modal's onDismiss (iOS) once it's fully gone.
  var onPaywallDismissed = function() { runPendingExport(); };

  var runPendingExport = function() {
    var fn = pendingExport.current;
    if (!fn) return; // already ran, or the user cancelled
    pendingExport.current = null;
    fn();
  };

  var onPaywallCancel = function() {
    setPaywallOpen(false);
    pendingExport.current = null;
  };

  if (!session) return null;
  var t = session.transactions;
  var bInc = t.filter(function(x) { return x.type === 'credit' && x.isBusiness; });
  var bExp = t.filter(function(x) { return x.type === 'debit' && x.isBusiness; });
  var totInc = bInc.reduce(function(s,x) { return s+x.amountCents; }, 0);
  // Expenses count at their deductible value, not what was charged. Income is
  // never reduced — a business share applies to what you SPEND.
  var totExp = bExp.reduce(function(s,x) { return s+effectiveDeductibleCents(x); }, 0);
  var net = totInc - totExp;
  // What the business share and the statutory caps took off business rows.
  // Distinct from exExp below, which is money excluded as personal outright.
  var reducedExp = bExp.reduce(function(s,x) { return s + (x.amountCents - effectiveDeductibleCents(x)); }, 0);
  var assetExp = bExp.reduce(function(s,x) { return s + (isAssetCategory(x.category) ? effectiveDeductibleCents(x) : 0); }, 0);
  var exInc = t.filter(function(x) { return x.type === 'credit' && !x.isBusiness; }).reduce(function(s,x) { return s+x.amountCents; }, 0);
  var exExp = t.filter(function(x) { return x.type === 'debit' && !x.isBusiness; }).reduce(function(s,x) { return s+x.amountCents; }, 0);
  // Single source of truth — see src/utils/taxEstimate.js (TAX_YEAR).
  var taxYear = String(TAX_YEAR);

  // Tax set-aside estimate. Net profit for Schedule C is business
  // income minus business expenses minus the above-the-line Schedule C
  // deductions (mileage, line 9; home office, line 30). mileage.deduction
  // is a float dollar value from the mileage subsystem, so convert to
  // cents; the home-office deduction is already integer cents.
  var mileageDeductionCents = dollarsToCents(mileage.deduction);
  var homeOfficeCents = homeOfficeDeduction(homeSqft);
  var netForTaxCents = net - mileageDeductionCents - homeOfficeCents;
  var estimate = estimateTaxes(netForTaxCents, fedRate);
  var estimatePct = fractionToPct(estimate.fraction);

  // Persist the square footage when the user finishes editing the input.
  var commitHomeSqft = async function() {
    try {
      var saved = await setHomeOfficeSqft(homeSqft);
      // Reflect the clamp (e.g. 400 → 300) back into the field.
      setHomeSqft(saved.sqft > 0 ? String(saved.sqft) : '');
    } catch (e) { /* in-memory value stands */ }
  };

  var changeFedRate = async function(rate) {
    setFedRateState(rate);
    try { await setFedRate(rate); } catch (e) { /* in-memory value stands */ }
  };

  // PDF export language (brief 10) — independent of the app language,
  // remembered per export. Optimistic; the write is fire-and-forget.
  var choosePdfLocale = function(loc) {
    setPdfLocalePref(loc);
    try { setPdfLocale(loc); } catch (e) { /* in-memory value stands */ }
  };

  // Suggested per-quarter installment = current set-aside estimate ÷ 4.
  var perQuarterCents = Math.round(estimate.totalCents / 4);
  var nextDue = nextDueDate(new Date());

  var toggleReminders = async function(value) {
    if (reminderBusy) return;
    setReminderBusy(true);
    try {
      if (value) {
        var res = await enableReminders(perQuarterCents);
        if (res.ok) {
          setRemindersOn(true);
        } else {
          setRemindersOn(false);
          if (res.reason === 'denied') {
            Alert.alert(tr('reminders.deniedTitle'), tr('reminders.deniedBody'));
          }
        }
      } else {
        await disableReminders();
        setRemindersOn(false);
      }
    } catch (e) {
      setRemindersOn(false);
    } finally {
      setReminderBusy(false);
    }
  };

  var sources = [];
  var seenSrc = {};
  t.forEach(function(x) { if (!seenSrc[x.source]) { seenSrc[x.source] = true; sources.push(x.source); } });

  var bySource = sources.map(function(src) {
    var stxns = t.filter(function(x) { return x.source === src; });
    return {
      source: src,
      total: stxns.length,
      bizInc: stxns.filter(function(x) { return x.type === 'credit' && x.isBusiness; }).reduce(function(s,x) { return s+x.amountCents; }, 0),
      bizExp: stxns.filter(function(x) { return x.type === 'debit' && x.isBusiness; }).reduce(function(s,x) { return s+effectiveDeductibleCents(x); }, 0),
    };
  });

  var exportPDF = async function() {
    var today = new Date();
    var dateStr = (today.getMonth()+1) + '/' + today.getDate() + '/' + today.getFullYear();
    // Document-language lookup (brief 10) — every literal in the PDF HTML
    // reads through P so the exported document's language is whatever the
    // user chose for the PDF, independent of the app UI language.
    var P = function(key, params) { return tIn(pdfLocale, key, params); };
    var srcLabel = function(key) { return sourceLabelIn(pdfLocale, key); };

    var incRows = bInc.map(function(x) {
      return '<tr><td class="td">' + x.date + '</td><td class="td">' + x.description + '</td><td class="td" style="color:#888">' + srcLabel(x.source) + '</td><td class="td amt" style="color:#059669">+' + fmt(x.amountCents) + '</td></tr>';
    }).join('');

    var expRows = bExp.map(function(x) {
      // Show what was charged, then the deductible value when they differ —
      // a preparer needs both, and a bare reduced number looks like an error.
      // These strings go in the DOCUMENT language (brief 10), not the UI's.
      var ded = effectiveDeductibleCents(x);
      var note = '';
      if (ded !== x.amountCents) {
        var pct = normalizeBusinessPct(x.businessPct, x.category);
        var bits = [];
        if (pct !== 100) bits.push(pct + '% ' + tIn(pdfLocale, 'summary.pdfBusinessShare'));
        if (statutoryRateFor(x.category) !== 1) bits.push(tIn(pdfLocale, 'summary.pdfStatutoryCap'));
        note = '<div style="color:#888;font-size:10px">' + bits.join(' · ') + ' &rarr; ' + fmt(ded) + '</div>';
      }
      return '<tr><td class="td">' + x.date + '</td><td class="td">' + x.description + note + '</td><td class="td" style="color:#888">' + srcLabel(x.source) + '</td><td class="td amt" style="color:#DC2626">-' + fmt(x.amountCents) + '</td></tr>';
    }).join('');

    // Category breakdown — the creator-specific addition. Each row
    // totals one category and shows its Schedule C line reference so
    // a user or their preparer can transcribe directly to the return.
    var incGroups = groupByCategory(bInc, pdfLocale);
    var expGroups = groupByCategory(bExp, pdfLocale);

    function groupRowsHtml(groups, color) {
      return groups.map(function(g) {
        return '<tr>'
          + '<td class="td" style="font-weight:600">' + g.label + '</td>'
          + '<td class="td" style="color:#888;font-size:10px">' + (g.schedC || '') + '</td>'
          + '<td class="td" style="color:#666;text-align:right">' + P('summary.pdfTxnSuffix', { count: g.count }) + '</td>'
          + '<td class="td amt" style="color:' + color + '">' + fmt(g.total) + '</td>'
          + '</tr>';
      }).join('');
    }
    var incGroupRows = groupRowsHtml(incGroups, '#059669');
    var expGroupRows = groupRowsHtml(expGroups, '#DC2626');

    // Brand mark + wordmark for the PDF header — Tajada wedge glyph
    // + lowercase wordmark. (The SplitLedger-era dual-brand branch
    // was removed after the fork; src/brand/index.js now only exports
    // the Tajada brand.)
    // NOTE: the PDF body's data colors (income green / expense red)
    // are still literal hex; re-theming them for Tajada is a
    // follow-up, best done after the placeholder palette gets design
    // review.
    var brandMark = '<svg width="50" height="46" viewBox="0 0 240 220" style="vertical-align:middle;margin-right:14px">'
      + '<path d="M 32 18 L 132 18 L 198 84 L 198 188 A 32 32 0 0 1 166 220 L 32 220 A 32 32 0 0 1 0 188 L 0 50 A 32 32 0 0 1 32 18 Z" fill="#14100C"/>'
      + '<path d="M 148 0 L 232 0 A 8 8 0 0 1 240 8 L 240 60 Z" fill="#C99A2C"/>'
      + '</svg>';
    var brandWordmark = '<span style="font-size:32px;color:#14100C;font-weight:700;letter-spacing:-1px;vertical-align:middle">' + brand.displayName.toLowerCase() + '</span>';

    var html = '<html><head><meta charset="utf-8"><style>'
      // Force print engines to honor our pill fill colors instead of
      // stripping backgrounds for ink-saving. Without this, blue/green
      // pills can come out hollow on some PDF renderers.
      + '* { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }'
      + 'body { font-family: Helvetica, Arial, sans-serif; color: #111; padding: 0; margin: 0; }'
      + '.hdr { padding: 28px 32px; margin: 0; }'
      + '.hdr svg { vertical-align: middle; margin-right: 10px; }'
      + '.body { padding: 24px 32px; }'
      + '.cards { margin-bottom: 20px; }'
      + '.cards td { border-radius: 8px; padding: 14px 16px; text-align: center; }'
      + '.cards h4 { font-size: 9px; letter-spacing: 1px; margin: 0 0 4px; font-weight: bold; }'
      + '.cards p { font-size: 22px; font-weight: bold; margin: 0; }'
      + '.sec { font-size: 14px; font-weight: bold; margin: 24px 0 8px; padding-bottom: 6px; border-bottom: 2px solid #0B1D36; }'
      + '.th { padding: 6px 10px; font-size: 9px; color: #999; font-weight: bold; letter-spacing: 0.5px; text-align: left; border-bottom: 2px solid #DDD; }'
      + '.th-r { text-align: right; }'
      + '.td { padding: 6px 10px; font-size: 11px; border-bottom: 1px solid #EEE; }'
      + '.amt { text-align: right; font-weight: bold; }'
      + '.tot td { padding: 8px 10px; font-weight: bold; font-size: 12px; border-top: 2px solid #111; }'
      + '.ex { border: 1px solid #EEE; border-radius: 8px; padding: 12px 14px; margin: 16px 0; }'
      + '.ex h4 { font-size: 9px; color: #999; letter-spacing: 1px; margin: 0 0 6px; font-weight: bold; }'
      + '.ex-row { font-size: 11px; color: #666; margin-bottom: 3px; }'
      + '.sign td { width: 33%; padding-top: 4px; font-size: 9px; color: #999; border-top: 1px solid #CCC; }'
      + '.foot { margin-top: 32px; padding-top: 12px; border-top: 1px solid #DDD; font-size: 9px; color: #999; }'
      + '</style></head><body>'

      // Header — light theme so the PDF reads cleanly even when the
      // print engine strips background colors. Dashes are thicker and
      // use a dark slate gray, matching the "SplitLedger" text so the
      // mark reads as one cohesive unit. Logo is sized up so the
      // dashes don't disappear into sub-pixel anti-aliasing.
      + '<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-bottom:1px solid #E2E8F0"><tr><td style="padding:28px 32px;background-color:#FFFFFF">'
      + brandMark
      + brandWordmark
      + '<div style="color:#94A3B8;font-size:10px;letter-spacing:1.5px;margin-top:10px;font-weight:600">' + P('summary.pdfReportLabel', { year: taxYear }) + '</div>'
      + '</td></tr></table>'
      + '</div>'

      + '<div class="body">'

      // Summary cards
      + '<table class="cards" cellpadding="0" cellspacing="8" style="width:100%"><tr>'
      + '<td style="background-color:#ECFDF5;width:33%"><h4 style="color:#065F46">' + P('summary.pdfBizIncome') + '</h4><p style="color:#059669">' + fmt(totInc) + '</p></td>'
      + '<td style="background-color:#FEF2F2;width:33%"><h4 style="color:#991B1B">' + P('summary.pdfBizExpenses') + '</h4><p style="color:#DC2626">' + fmt(totExp) + '</p></td>'
      + '<td style="background-color:#EFF6FF;width:33%"><h4 style="color:#1E40AF">' + P('summary.pdfNetProfit') + '</h4><p style="color:' + (net >= 0 ? '#2563EB' : '#DC2626') + '">' + (net < 0 ? '-' : '') + fmt(Math.abs(net)) + '</p></td>'
      + '</tr></table>'

      // Excluded
      + '<div class="ex"><h4>' + P('summary.pdfExcludedHeader') + '</h4>'
      + '<div class="ex-row">' + P('summary.pdfPersonalIncome', { amount: fmt(exInc), count: t.filter(function(x) { return x.type === 'credit' && !x.isBusiness; }).length }) + '</div>'
      + '<div class="ex-row">' + P('summary.pdfPersonalExpenses', { amount: fmt(exExp), count: t.filter(function(x) { return x.type === 'debit' && !x.isBusiness; }).length }) + '</div>'
      + '</div>'

      // Mileage — Schedule C Line 9. Only render if the user actually
      // logged trips this year; an empty section in the PDF would
      // just be noise.
      + (mileage.count > 0 ? (
          '<div class="sec">' + P('summary.mileageSectionTitle') + '</div>'
          + '<div class="ex">'
          + '<div class="ex-row" style="font-size:13px;color:#111;font-weight:600">'
          + P('summary.mileageLine', { miles: String(mileage.miles), rate: mileage.rate.toFixed(3), deduction: fmt(mileage.deduction) })
          + '</div>'
          + '<div class="ex-row" style="margin-top:6px">'
          + P('summary.mileageNote', { count: mileage.count, year: mileage.year })
          + '</div>'
          + '</div>'
        ) : '')

      // Home office — Schedule C Line 30 (simplified method). Only
      // printed when the user entered square footage.
      + (homeOfficeCents > 0 ? (
          '<div class="sec">' + P('homeOffice.pdfTitle') + '</div>'
          + '<div class="ex">'
          + '<div class="ex-row" style="font-size:13px;color:#111;font-weight:600">'
          + P('homeOffice.pdfLine', { sqft: Math.min(parseInt(homeSqft, 10) || 0, MAX_SQFT), amount: fmt(homeOfficeCents) })
          + '</div>'
          + '<div class="ex-row" style="margin-top:6px">' + P('homeOffice.pdfNote') + '</div>'
          + '</div>'
        ) : '')

      // Tax set-aside estimate — informational, clearly labeled as an
      // estimate (not a return, not advice). Only printed when there's
      // positive net profit to tax.
      + (estimate.totalCents > 0 ? (
          '<div class="sec">' + P('summary.pdfEstimateTitle') + '</div>'
          + '<table cellpadding="0" cellspacing="0" style="width:100%">'
          + '<tr><td class="td">' + P('summary.pdfEstimateSeTax') + '</td><td class="td amt">' + fmt(estimate.seTaxCents) + '</td></tr>'
          + '<tr><td class="td">' + P('summary.pdfEstimateFedTax', { pct: Math.round(estimate.fedRate * 100) }) + '</td><td class="td amt">' + fmt(estimate.fedTaxCents) + '</td></tr>'
          + '<tr class="tot"><td>' + P('summary.pdfEstimateTotal') + '</td><td class="amt" style="color:#C99A2C">' + fmt(estimate.totalCents) + '</td></tr>'
          + '</table>'
          + '<div class="ex-row" style="margin-top:8px;font-size:10px;color:#999">' + P('summary.pdfEstimateDisclaimer') + '</div>'
        ) : '')

      // Estimated payments the user marked paid (brief 07) — the record a
      // CPA needs at filing. Only for this tax year, only when any exist.
      + (function() {
          var yearPayments = payments.filter(function(p) { return p && p.taxYear === TAX_YEAR; });
          if (yearPayments.length === 0) return '';
          var rows = yearPayments.map(function(p) {
            return '<tr><td class="td">' + P('summary.pdfPaymentQ', { q: p.quarter }) + '</td><td class="td">' + (p.paidDate || '') + '</td><td class="td amt">' + fmt(p.amountCents) + '</td></tr>';
          }).join('');
          return '<div class="sec">' + P('summary.pdfPaymentsTitle') + '</div>'
            + '<table cellpadding="0" cellspacing="0" style="width:100%">'
            + '<tr><th class="th">' + P('summary.pdfPaymentQuarter') + '</th><th class="th">' + P('summary.pdfPaymentDate') + '</th><th class="th th-r">' + P('summary.pdfPaymentAmount') + '</th></tr>'
            + rows
            + '<tr class="tot"><td></td><td class="amt" style="color:#999;font-size:11px;font-weight:normal">' + P('summary.pdfPaymentsTotal') + '</td><td class="amt">' + fmt(paidTotal(payments, TAX_YEAR)) + '</td></tr>'
            + '</table>';
        })()

      // Schedule C-ready category breakdown
      + (incGroups.length > 0 ? (
          '<div class="sec">' + P('summary.pdfIncomeByCategory') + '</div>'
          + '<table cellpadding="0" cellspacing="0" style="width:100%">'
          + '<tr><th class="th">' + P('summary.pdfColCategory') + '</th><th class="th">' + P('summary.pdfColSchedC') + '</th><th class="th" style="text-align:right">' + P('summary.pdfColCount') + '</th><th class="th th-r">' + P('summary.pdfColTotal') + '</th></tr>'
          + incGroupRows
          + '<tr class="tot"><td></td><td></td><td class="amt" style="color:#999;font-size:11px;font-weight:normal">' + P('summary.pdfTotalIncome') + '</td><td class="amt" style="color:#059669">+' + fmt(totInc) + '</td></tr>'
          + '</table>'
        ) : '')
      + (expGroups.length > 0 ? (
          '<div class="sec">' + P('summary.pdfExpensesByCategory') + '</div>'
          + '<table cellpadding="0" cellspacing="0" style="width:100%">'
          + '<tr><th class="th">' + P('summary.pdfColCategory') + '</th><th class="th">' + P('summary.pdfColSchedC') + '</th><th class="th" style="text-align:right">' + P('summary.pdfColCount') + '</th><th class="th th-r">' + P('summary.pdfColTotal') + '</th></tr>'
          + expGroupRows
          + '<tr class="tot"><td></td><td></td><td class="amt" style="color:#999;font-size:11px;font-weight:normal">' + P('summary.pdfTotalExpenses') + '</td><td class="amt" style="color:#DC2626">-' + fmt(totExp) + '</td></tr>'
          + '</table>'
        ) : '')

      // Income table
      + '<div class="sec">' + P('summary.pdfIncomeDetail', { count: bInc.length }) + '</div>'
      + '<table cellpadding="0" cellspacing="0" style="width:100%"><tr><th class="th">' + P('summary.pdfColDate') + '</th><th class="th">' + P('summary.pdfColDesc') + '</th><th class="th">' + P('summary.pdfColSource') + '</th><th class="th th-r">' + P('summary.pdfColAmount') + '</th></tr>'
      + incRows
      + '<tr class="tot"><td></td><td></td><td class="amt" style="color:#999;font-size:11px;font-weight:normal">' + P('summary.pdfTotalIncome') + '</td><td class="amt" style="color:#059669">+' + fmt(totInc) + '</td></tr>'
      + '</table>'

      // Expenses table
      + '<div class="sec">' + P('summary.pdfExpensesDetail', { count: bExp.length }) + '</div>'
      + '<table cellpadding="0" cellspacing="0" style="width:100%"><tr><th class="th">' + P('summary.pdfColDate') + '</th><th class="th">' + P('summary.pdfColDesc') + '</th><th class="th">' + P('summary.pdfColSource') + '</th><th class="th th-r">' + P('summary.pdfColAmount') + '</th></tr>'
      + expRows
      + '<tr class="tot"><td></td><td></td><td class="amt" style="color:#999;font-size:11px;font-weight:normal">' + P('summary.pdfTotalExpenses') + '</td><td class="amt" style="color:#DC2626">-' + fmt(totExp) + '</td></tr>'
      + '</table>'

      // Signature
      + '<table style="width:100%;margin-top:50px" cellpadding="0" cellspacing="16"><tr>'
      + '<td class="sign">' + P('summary.pdfSignReviewer') + '</td>'
      + '<td class="sign">' + P('summary.pdfSignDate') + '</td>'
      + '<td class="sign">' + P('summary.pdfSignPreparer') + '</td>'
      + '</tr></table>'

      // Footer — the attribution line (brief 09) is the distribution
      // strategy: the report lands in the preparer's inbox and quietly
      // names its tooling. Restrained: one line, small, above the
      // generation/disclaimer text. URL comes from a single constant.
      + '<div class="foot">'
      + P('summary.pdfPreparerAttribution', { brand: brand.displayName, url: PREPARER_URL }) + '<br>'
      + P('summary.pdfFooter', { brand: brand.displayName, date: dateStr, total: t.length, biz: bInc.length + bExp.length }) + '<br>'
      + P('summary.pdfDisclaimer')
      + '</div>'

      + '</div></body></html>';

    try {
      var fileName = brand.displayName + '_' + taxYear + '.pdf';
      var filePath = FileSystem.cacheDirectory + fileName;
      try { await FileSystem.deleteAsync(filePath, { idempotent: true }); } catch(e) {}
      var result = await Print.printToFileAsync({ html: html, base64: false });
      await FileSystem.moveAsync({ from: result.uri, to: filePath });
      await Sharing.shareAsync(filePath, { mimeType: 'application/pdf', dialogTitle: brand.displayName + ' ' + taxYear + ' Tax Report' });
      return true;
    } catch (e) {
      // First attempt failed — log it (don't swallow) before the fallback.
      console.warn('[export] PDF share failed, retrying:', e);
      try {
        var fallback = await Print.printToFileAsync({ html: html });
        await Sharing.shareAsync(fallback.uri, { mimeType: 'application/pdf' });
        return true;
      } catch (e2) {
        console.warn('[export] PDF share fallback failed:', e2);
        Alert.alert(tr('common.error'), tr('summary.pdfError', { msg: e2.message || '' }));
        return false;
      }
    }
  };

  var exportCSV = async function() {
    // Export document → export language (matches the PDF toggle), not the
    // app UI language, so a preparer gets one consistent language.
    var biz = t.filter(function(x) { return x.isBusiness; });
    var csv = tIn(pdfLocale, 'summary.csvHeader') + '\n' + biz.map(function(x) {
      // Charged amount stays in its original column so existing importers
      // keep working; the deductible value and the share are appended.
      var ded = x.type === 'debit' ? effectiveDeductibleCents(x) : x.amountCents;
      var pct = x.type === 'debit' ? normalizeBusinessPct(x.businessPct, x.category) : 100;
      return '"' + x.date + '","' + x.description.replace(/"/g,'""') + '","' + sourceLabelIn(pdfLocale, x.source) + '","' + x.type + '","' + (x.type==='debit'?'-':'') + centsToFixedString(x.amountCents) + '","' + pct + '","' + (x.type==='debit'?'-':'') + centsToFixedString(ded) + '","' + (isAssetCategory(x.category) ? '1' : '') + '"';
    }).join('\n');
    var csvName = brand.displayName + '_' + taxYear + '.csv';
    var csvPath = FileSystem.cacheDirectory + csvName;
    try {
      try { await FileSystem.deleteAsync(csvPath, { idempotent: true }); } catch(e) {}
      await FileSystem.writeAsStringAsync(csvPath, csv);
      await Sharing.shareAsync(csvPath, { mimeType: 'text/csv', dialogTitle: brand.displayName + ' ' + taxYear + ' Transactions' });
    } catch (e) {
      Alert.alert(tr('common.error'), tr('summary.csvError', { msg: e.message || '' }));
    }
  };

  // Brief 09 — "Enviar a tu preparador". The share screen is free to
  // view; the unlock gate fires on confirm (same paywall as the raw
  // export). On a successful share, a quiet toast closes the loop.
  var confirmSend = function() {
    // Close the Modal FIRST; run the share only once it's gone. On iOS
    // the share sheet cannot be presented while the Modal is up — doing
    // so silently no-ops. onShareDismissed (Modal onDismiss) fires the
    // deferred action; Android has no onDismiss, so fall back to a delay.
    pendingShare.current = true;
    setShareOpen(false);
    // iOS runs this from the Modal's onDismiss; the timeout is a safety
    // net for the rare case onDismiss doesn't fire (RN has had
    // intermittent bugs with onDismiss on transparent modals) — without
    // it, the share would never happen on iOS. runPendingShare is
    // idempotent, so whichever fires first wins and the other no-ops.
    setTimeout(runPendingShare, Platform.OS === 'ios' ? 700 : 300);
  };

  // Called from ShareSheet's Modal onDismiss (iOS) once it's fully gone.
  var onShareDismissed = function() { runPendingShare(); };

  var runPendingShare = function() {
    if (!pendingShare.current) return; // e.g. the user cancelled
    pendingShare.current = false;
    withUnlock(shareToPreparer);
  };

  var shareToPreparer = async function() {
    // Surface failures instead of dying silently — the whole point of
    // this fix. exportPDF also alerts internally, but a throw here (or a
    // rejected share) must not vanish.
    try {
      var ok = await exportPDF();
      if (ok) Alert.alert(tr('share.sentTitle'), tr('share.sentBody'));
    } catch (e) {
      Alert.alert(tr('common.error'), tr('summary.pdfError', { msg: (e && e.message) || '' }));
    }
  };

  var markDone = async function() {
    var u = Object.assign({}, session, { status: 'done', updatedAt: new Date().toISOString() });
    await saveSession(u);
    setSession(u);
  };

  return (
    <SafeAreaView style={s.container}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={true}
        contentInsetAdjustmentBehavior="automatic"
      >
        <Text style={s.title}>{tr('summary.title')}</Text>
        <Text style={s.sub}>{tr('summary.sub', { name: session.name, count: t.length })}</Text>

        <View style={s.hero}>
          <Text style={s.heroLabel}>{tr('summary.netLabel')}</Text>
          <Text style={[s.heroVal, { color: net >= 0 ? colors.income : colors.expense }]}>{net < 0 ? '-' : ''}{fmt(Math.abs(net))}</Text>
          <Text style={s.heroSub}>{tr('summary.bizTxns', { count: bInc.length + bExp.length })}</Text>
        </View>

        <View style={s.gridRow}>
          <View style={[s.gridCard, { borderColor: colors.incomeBorder }]}>
            <Text style={[s.gridLabel, { color: colors.incomeLabel }]}>{tr('summary.bizIncome')}</Text>
            <Text style={[s.gridVal, { color: colors.income }]}>{fmt(totInc)}</Text>
            <Text style={s.gridSub}>{tr('home.txnCount', { count: bInc.length })}</Text>
          </View>
          <View style={[s.gridCard, { borderColor: colors.expenseBorder }]}>
            <Text style={[s.gridLabel, { color: colors.expenseLabel }]}>{tr('summary.bizExpenses')}</Text>
            <Text style={[s.gridVal, { color: colors.expense }]}>{fmt(totExp)}</Text>
            <Text style={s.gridSub}>{tr('home.txnCount', { count: bExp.length })}</Text>
          </View>
        </View>

        {/* Home-office simplified deduction (Schedule C line 30). Sits
            above the estimate so adding square footage visibly lowers
            the set-aside. */}
        <View style={s.hoCard}>
          <Text style={s.hoTitle}>{tr('homeOffice.title')}</Text>
          <Text style={s.hoPrompt}>{tr('homeOffice.prompt')}</Text>
          <View style={s.hoInputRow}>
            <TextInput
              style={s.hoInput}
              value={homeSqft}
              onChangeText={setHomeSqft}
              onEndEditing={commitHomeSqft}
              onBlur={commitHomeSqft}
              keyboardType="number-pad"
              placeholder={tr('homeOffice.inputPlaceholder')}
              placeholderTextColor={colors.textFaint}
              maxLength={3}
              returnKeyType="done"
            />
            <Text style={s.hoUnit}>{tr('homeOffice.unit')}</Text>
          </View>
          {homeOfficeCents > 0 ? (
            <View style={s.hoResult}>
              <Text style={s.hoDeduction}>{tr('homeOffice.deduction', { amount: fmt(homeOfficeCents) })}</Text>
              <Text style={s.hoFormula}>{tr('homeOffice.formula', { sqft: Math.min(parseInt(homeSqft, 10) || 0, MAX_SQFT) })}</Text>
            </View>
          ) : null}
          <Text style={s.hoDisclaimer}>{tr('homeOffice.disclaimer')}</Text>
        </View>

        {/* Tax set-aside estimator — the "how much do I owe?" answer.
            SE tax is computed precisely; the federal portion uses the
            user-adjustable marginal rate chips below. Only shown when
            there's positive net profit to tax. */}
        {estimate.totalCents > 0 ? (
          <View style={s.estCard}>
            <Text style={s.estTitle}>{tr('estimate.title')}</Text>
            <Text style={s.estBig}>{tr('estimate.setAside', { amount: fmt(estimate.totalCents) })}</Text>
            <Text style={s.estPct}>{tr('estimate.pctOfNet', { pct: estimatePct })}</Text>

            <View style={s.estRow}>
              <Text style={s.estRowLabel}>{tr('estimate.seTax')}</Text>
              <Text style={s.estRowVal}>{fmt(estimate.seTaxCents)}</Text>
            </View>
            <View style={s.estRow}>
              <Text style={s.estRowLabel}>{tr('estimate.fedTax')}</Text>
              <Text style={s.estRowVal}>{fmt(estimate.fedTaxCents)}</Text>
            </View>

            <Text style={s.estRateLabel}>{tr('estimate.fedRateLabel')}</Text>
            <View style={s.estChips}>
              {FED_RATE_PRESETS.map(function(r) {
                var active = Math.abs(r - fedRate) < 0.0001;
                return (
                  <TouchableOpacity
                    key={r}
                    style={[s.estChip, active ? s.estChipOn : null]}
                    onPress={function() { changeFedRate(r); }}
                  >
                    <Text style={[s.estChipTxt, active ? s.estChipTxtOn : null]}>{Math.round(r * 100)}%</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={s.estDisclaimer}>{tr('estimate.disclaimer')}</Text>
          </View>
        ) : null}

        {/* Quarterly estimated-tax reminders — local notifications at
            the four IRS installment deadlines. Coupled to the estimate
            so we have a per-quarter amount to suggest. */}
        {estimate.totalCents > 0 ? (
          <View style={s.remCard}>
            <View style={s.remHeadRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={s.remTitle}>{tr('reminders.title')}</Text>
                {nextDue ? (
                  <Text style={s.remNext}>{tr('reminders.next', { date: formatDueDate(nextDue.date) })}</Text>
                ) : null}
                <Text style={s.remAmt}>{tr('reminders.perQuarter', { amount: fmt(perQuarterCents) })}</Text>
                <Text style={s.remBased}>{tr('reminders.basedOn')}</Text>
              </View>
              <Switch
                value={remindersOn}
                onValueChange={toggleReminders}
                disabled={reminderBusy}
                trackColor={{ true: colors.accent, false: colors.cardBorder }}
                thumbColor={'#FFFFFF'}
              />
            </View>
            {remindersOn && nextDue ? (
              <Text style={s.remOnHint}>{tr('reminders.onHint', { date: formatDueDate(nextDue.date) })}</Text>
            ) : null}
          </View>
        ) : null}

        {bySource.length > 1 && (
          <View style={s.sourceCard}>
            <Text style={s.sourceTitle}>{tr('summary.bySource')}</Text>
            {bySource.map(function(src) {
              return (
                <View key={src.source} style={s.sourceRow}>
                  <Text style={s.sourceName}>{sourceLabel(src.source)}</Text>
                  <Text style={s.sourceCount}>{tr('summary.txnsShort', { count: src.total })}</Text>
                  <Text style={[s.sourceAmt, { color: colors.income }]}>{fmt(src.bizInc)}</Text>
                  <Text style={[s.sourceAmt, { color: colors.expense }]}>{fmt(src.bizExp)}</Text>
                </View>
              );
            })}
          </View>
        )}

        <View style={s.exCard}>
          <Text style={s.exTitle}>{tr('summary.excludedTitle')}</Text>
          <View style={s.exRow}><Text style={s.exLabel}>{tr('summary.incomeRemoved')}</Text><Text style={s.exVal}>{fmt(exInc)}</Text></View>
          <View style={s.exRow}><Text style={s.exLabel}>{tr('summary.expensesRemoved')}</Text><Text style={s.exVal}>{fmt(exExp)}</Text></View>
          {reducedExp > 0 && (
            <View style={s.exRow}>
              <Text style={s.exLabel}>{tr('summary.reducedLabel')}</Text>
              <Text style={s.exVal}>{fmt(reducedExp)}</Text>
            </View>
          )}
        </View>

        {/* Equipment is an asset, not a same-year expense. It stays in the
            total — the user did buy it for the business — but it gets named
            here so nobody assumes the whole amount lands on this year's
            return. The election is the preparer's call, never the app's. */}
        {assetExp > 0 && (
          <View style={s.exCard}>
            <View style={s.exRow}>
              <Text style={s.exLabel}>{tr('summary.assetLabel')}</Text>
              <Text style={s.exVal}>{fmt(assetExp)}</Text>
            </View>
            <Text style={s.assetNote}>{tr('summary.assetNote')}</Text>
          </View>
        )}

        {/* Mileage callout — only shown when the user has logged trips
            for this tax year. The on-screen card mirrors the PDF
            section so what the user sees is what they export. */}
        {mileage.count > 0 && (
          <View style={s.mileageCard}>
            <Text style={s.mileageTitle}>{tr('summary.mileageSectionTitle')}</Text>
            <Text style={s.mileageLine}>
              {tr('summary.mileageLine', {
                miles: String(mileage.miles),
                rate: mileage.rate.toFixed(3),
                deduction: fmt(mileage.deduction),
              })}
            </Text>
            <Text style={s.mileageNote}>
              {tr('summary.mileageNote', { count: mileage.count, year: mileage.year })}
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={s.reconcileBtn}
          onPress={function() { navigation.navigate('Reconcile1099', { recordedIncomeCents: totInc }); }}
        >
          <Text style={s.reconcileBtnTxt}>{tr('summary.reconcileBtn')}</Text>
        </TouchableOpacity>

        {/* PDF export language (brief 10) — independent of the app UI
            language, since most US preparers work in English even for
            Spanish-speaking clients. Defaults to the app language. */}
        <View style={s.pdfLangRow}>
          <Text style={s.pdfLangLabel}>{tr('summary.pdfLangLabel')}</Text>
          <View style={s.pdfLangChips}>
            {[['es', 'settings.langEs'], ['en', 'settings.langEn']].map(function(pair) {
              var active = pdfLocale === pair[0];
              return (
                <TouchableOpacity
                  key={pair[0]}
                  style={[s.pdfLangChip, active ? s.pdfLangChipOn : null]}
                  onPress={function() { choosePdfLocale(pair[0]); }}
                  activeOpacity={0.85}
                >
                  <Text style={[s.pdfLangChipTxt, active ? s.pdfLangChipTxtOn : null]}>{tr(pair[1])}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Primary action — the framed hand-off to the preparer. The
            raw-file exports below are demoted to secondary text links so
            the recommended path reads first. Both still run through the
            same withUnlock gate as before. */}
        <TouchableOpacity style={s.sendBtn} onPress={function() { setShareOpen(true); }}>
          <Text style={[s.exportTxt, s.sendBtnTxt, { color: colors.accentText }]}>{tr('summary.sendToPreparer')}</Text>
        </TouchableOpacity>

        <View style={s.secondaryExportRow}>
          <TouchableOpacity onPress={function() { withUnlock(exportPDF); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={s.secondaryExportLink}>{tr('summary.saveOnlyPdf')}</Text>
          </TouchableOpacity>
          <Text style={s.secondaryExportSep}>·</Text>
          <TouchableOpacity onPress={function() { withUnlock(exportCSV); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={s.secondaryExportLink}>{tr('summary.exportCsv')}</Text>
          </TouchableOpacity>
        </View>

        {session.status !== 'done' && (
          <TouchableOpacity style={s.doneBtn} onPress={markDone}><Text style={[s.exportTxt, { color: colors.accentText }]}>{tr('summary.markDone')}</Text></TouchableOpacity>
        )}
      </ScrollView>

      {/* One-time IAP paywall — gates both export buttons. After a
          successful purchase / restore, the pending export re-fires
          automatically so the user doesn't have to tap again. */}
      <Paywall
        visible={paywallOpen}
        onUnlocked={onPaywallUnlocked}
        onCancel={onPaywallCancel}
        onDismiss={onPaywallDismissed}
      />

      {/* Share screen (brief 09) — frames the hand-off to the preparer
          before the native share sheet fires. */}
      <ShareSheet
        visible={shareOpen}
        year={taxYear}
        onConfirm={confirmSend}
        onCancel={function() { setShareOpen(false); }}
        onDismiss={onShareDismissed}
      />
    </SafeAreaView>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.screenBg },
  title: { fontSize: 22, fontWeight: '600', color: colors.textPrimary },
  sub: { fontSize: 13, color: colors.textFaint, marginTop: 4, marginBottom: 20 },
  hero: { backgroundColor: colors.heroBg, borderRadius: 16, padding: 20, alignItems: 'center', marginBottom: 16 },
  heroLabel: { fontSize: 9, color: colors.heroTextFaint, textTransform: 'uppercase', letterSpacing: 1 },
  heroVal: { fontSize: 32, fontWeight: '700', marginTop: 4 },
  heroSub: { fontSize: 11, color: colors.heroTextLabel, marginTop: 4 },
  gridRow: { flexDirection: 'row', marginBottom: 12 },
  gridCard: { flex: 1, backgroundColor: colors.card, borderRadius: 8, padding: 12, alignItems: 'center', borderWidth: 1, marginHorizontal: 4 },
  gridLabel: { fontSize: 9, fontWeight: '600', textTransform: 'uppercase' },
  gridVal: { fontSize: 18, fontWeight: '700', marginTop: 2 },
  gridSub: { fontSize: 11, color: colors.textFaint, marginTop: 2 },
  sourceCard: { backgroundColor: colors.card, borderRadius: 8, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.cardBorder },
  sourceTitle: { fontSize: 9, color: colors.textFaint, textTransform: 'uppercase', marginBottom: 8, letterSpacing: 1 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  sourceName: { flex: 2, fontSize: 13, fontWeight: '500', color: colors.textPrimary },
  sourceCount: { flex: 1, fontSize: 11, color: colors.textFaint, textAlign: 'center' },
  sourceAmt: { flex: 1, fontSize: 11, fontWeight: '600', textAlign: 'right' },
  exCard: { backgroundColor: colors.card, borderRadius: 8, padding: 12, marginBottom: 20, borderWidth: 1, borderColor: colors.cardBorder },
  exTitle: { fontSize: 9, color: colors.textFaint, textTransform: 'uppercase', marginBottom: 8 },
  exRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  exLabel: { fontSize: 13, color: colors.textSecondary },
  exVal: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  assetNote: { fontSize: 11, color: colors.textSecondary, marginTop: 6, lineHeight: 15 },
  mileageCard: { backgroundColor: colors.incomeBg, borderRadius: 8, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: colors.incomeBorder },
  mileageTitle: { fontSize: 10, color: colors.incomeLabel, textTransform: 'uppercase', letterSpacing: 1, fontWeight: '700', marginBottom: 6 },
  mileageLine: { fontSize: 14, color: colors.textPrimary, fontWeight: '700' },
  mileageNote: { fontSize: 11, color: colors.textSecondary, marginTop: 4, lineHeight: 15 },
  estCard: { backgroundColor: colors.card, borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: colors.accent },
  estTitle: { fontSize: 10, color: colors.textFaint, textTransform: 'uppercase', letterSpacing: 1, fontWeight: '700' },
  estBig: { fontSize: 28, fontWeight: '700', color: colors.accent, marginTop: 4 },
  estPct: { fontSize: 12, color: colors.textSecondary, marginTop: 2, marginBottom: 10 },
  estRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5, borderTopWidth: 1, borderTopColor: colors.cardBorder },
  estRowLabel: { fontSize: 13, color: colors.textSecondary, flex: 1, paddingRight: 8 },
  estRowVal: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  estRateLabel: { fontSize: 10, color: colors.textFaint, textTransform: 'uppercase', letterSpacing: 1, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  estChips: { flexDirection: 'row', flexWrap: 'wrap' },
  estChip: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 100, borderWidth: 1, borderColor: colors.cardBorder, marginRight: 8, marginBottom: 4 },
  estChipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  estChipTxt: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  estChipTxtOn: { color: colors.accentText },
  estDisclaimer: { fontSize: 10, color: colors.textFaint, marginTop: 12, lineHeight: 14 },
  remCard: { backgroundColor: colors.card, borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: colors.cardBorder },
  remHeadRow: { flexDirection: 'row', alignItems: 'center' },
  remTitle: { fontSize: 10, color: colors.textFaint, textTransform: 'uppercase', letterSpacing: 1, fontWeight: '700' },
  remNext: { fontSize: 14, color: colors.textPrimary, fontWeight: '600', marginTop: 4 },
  remAmt: { fontSize: 13, color: colors.accent, fontWeight: '700', marginTop: 2 },
  remBased: { fontSize: 11, color: colors.textFaint, marginTop: 2 },
  remOnHint: { fontSize: 11, color: colors.textSecondary, marginTop: 10, lineHeight: 15 },
  hoCard: { backgroundColor: colors.card, borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: colors.cardBorder },
  hoTitle: { fontSize: 10, color: colors.textFaint, textTransform: 'uppercase', letterSpacing: 1, fontWeight: '700' },
  hoPrompt: { fontSize: 13, color: colors.textSecondary, marginTop: 6, lineHeight: 18 },
  hoInputRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  hoInput: { flex: 1, backgroundColor: colors.screenBg, borderRadius: 8, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: colors.textPrimary },
  hoUnit: { fontSize: 13, color: colors.textFaint, marginLeft: 10 },
  hoResult: { marginTop: 12 },
  hoDeduction: { fontSize: 16, fontWeight: '700', color: colors.accent },
  hoFormula: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  hoDisclaimer: { fontSize: 10, color: colors.textFaint, marginTop: 12, lineHeight: 14 },
  reconcileBtn: { backgroundColor: colors.card, borderRadius: 8, padding: 13, alignItems: 'center', marginBottom: 10, borderWidth: 1, borderColor: colors.accent },
  reconcileBtnTxt: { fontSize: 13, fontWeight: '700', color: colors.accent },
  pdfLangRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  pdfLangLabel: { fontSize: 12, color: colors.textFaint, fontWeight: '600' },
  pdfLangChips: { flexDirection: 'row' },
  pdfLangChip: { paddingVertical: 5, paddingHorizontal: 12, borderRadius: 100, borderWidth: 1, borderColor: colors.cardBorder, marginLeft: 8 },
  pdfLangChipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  pdfLangChipTxt: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  pdfLangChipTxtOn: { color: colors.accentText },
  sendBtn: { backgroundColor: colors.accent, borderRadius: 8, padding: 16, alignItems: 'center', marginBottom: 6 },
  sendBtnTxt: { fontSize: 15, fontWeight: '700' },
  secondaryExportRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginBottom: 8, marginTop: 2 },
  secondaryExportLink: { fontSize: 13, color: colors.textFaint, fontWeight: '500', textDecorationLine: 'underline', paddingHorizontal: 8, paddingVertical: 2 },
  secondaryExportSep: { fontSize: 13, color: colors.textFaint },
  exportTxt: { fontSize: 13, fontWeight: '600' },
  doneBtn: { backgroundColor: colors.income, borderRadius: 8, padding: 14, alignItems: 'center' },
  });
}
