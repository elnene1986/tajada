// Estimated quarterly-tax card — brief 07.
//
// Collapsed: a quiet Home card under the deduction counter —
// "Próxima cuota estimada — {fecha} · aparta ~{monto}". Tapping expands a
// themed modal that shows the math in plain language, a "Ya lo pagué"
// button (records the payment — the app never moves money), an IRS Direct
// Pay link-out, and the "no es asesoría fiscal" disclaimer.
//
// The brand frame: tu tajada is what you keep; this is the IRS's tajada.
//
// Presentational: all figures are computed by HomeScreen (integer cents)
// and passed in. Themed via useTheme() + component-scope makeStyles.

import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, Modal, ScrollView, StyleSheet, Linking, Alert } from 'react-native';
import { fmtCents } from '../utils/money';
import { IRS_DIRECT_PAY_URL } from '../config/links';
import { useTheme } from '../theme';
import { t } from '../i18n';

export default function EstimatedTaxCard(props) {
  var { colors } = useTheme();
  var s = useMemo(function() { return makeStyles(colors); }, [colors]);
  var [open, setOpen] = useState(false);

  var covered = props.cuotaCents <= 0;

  var confirmPaid = function() {
    Alert.alert(
      t('estTax.markPaid'),
      t('estTax.markPaidConfirm', { amount: fmtCents(props.cuotaCents), q: props.quarter }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('estTax.markPaid'), onPress: function() {
          setOpen(false);
          if (props.onMarkPaid) props.onMarkPaid();
        } },
      ]
    );
  };

  function Row({ label, value, strong }) {
    return (
      <View style={s.row}>
        <Text style={[s.rowLabel, strong && s.rowLabelStrong]}>{label}</Text>
        <Text style={[s.rowValue, strong && s.rowValueStrong]}>{value}</Text>
      </View>
    );
  }

  return (
    <>
      <TouchableOpacity style={s.card} onPress={function() { setOpen(true); }} activeOpacity={0.85}>
        <Text style={s.cardLabel}>{t('estTax.cardLabel')}</Text>
        <Text style={s.cardValue}>
          {covered
            ? t('estTax.cardCovered', { date: props.dueLabel })
            : t('estTax.cardValue', { date: props.dueLabel, amount: fmtCents(props.cuotaCents) })}
        </Text>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={function() { setOpen(false); }}>
        <View style={s.scrim}>
          <View style={s.sheet}>
            <ScrollView contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
              <View style={s.handle} />
              <Text style={s.title}>{t('estTax.detailTitle')}</Text>

              <View style={s.mathBlock}>
                <Row label={t('estTax.net')} value={fmtCents(props.netProfitCents)} />
                <Row label={t('estTax.seTax')} value={fmtCents(props.seTaxCents)} />
                <Row label={t('estTax.fedTax', { pct: props.fedRatePct })} value={fmtCents(props.fedTaxCents)} />
                <Row label={t('estTax.annualTotal')} value={fmtCents(props.annualTotalCents)} strong />
              </View>

              {props.usedSafeHarbor ? (
                <Text style={s.safeHarbor}>
                  {t('estTax.safeHarbor', { amount: fmtCents(props.lastYearTaxCents) })}
                </Text>
              ) : null}

              <View style={s.mathBlock}>
                <Row label={t('estTax.perQuarter')} value={fmtCents(props.perQuarterCents)} />
                {props.paidTotalCents > 0 ? (
                  <Row label={t('estTax.paidSoFar')} value={fmtCents(props.paidTotalCents)} />
                ) : null}
                <Row label={t('estTax.nextQuota', { date: props.dueLabel })} value={fmtCents(props.cuotaCents)} strong />
              </View>

              {!covered ? (
                <TouchableOpacity style={s.paidBtn} onPress={confirmPaid} activeOpacity={0.85}>
                  <Text style={s.paidBtnTxt}>{t('estTax.markPaid')}</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity style={s.payBtn} onPress={function() { Linking.openURL(IRS_DIRECT_PAY_URL); }} activeOpacity={0.85}>
                <Text style={s.payBtnTxt}>{t('estTax.directPay')}</Text>
              </TouchableOpacity>

              <Text style={s.disclaimer}>{t('estTax.disclaimer')}</Text>
              <Text style={s.safeNote}>{t('estTax.safeHarborNote')}</Text>

              <TouchableOpacity style={s.closeBtn} onPress={function() { setOpen(false); }}>
                <Text style={s.closeTxt}>{t('estTax.close')}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    card: { width: '100%', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 16 },
    cardLabel: { fontSize: 10, color: colors.textFaint, letterSpacing: 1, textTransform: 'uppercase', fontWeight: '700' },
    cardValue: { fontSize: 15, color: colors.textPrimary, fontWeight: '600', marginTop: 4 },

    scrim: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' },
    sheet: { backgroundColor: colors.screenBg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 34, maxHeight: '88%' },
    handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.cardBorder, alignSelf: 'center', marginBottom: 16 },
    title: { fontSize: 20, fontWeight: '700', color: colors.textPrimary, letterSpacing: -0.4, marginBottom: 16 },

    mathBlock: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 12, marginBottom: 12 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7 },
    rowLabel: { flex: 1, fontSize: 13, color: colors.textSecondary, marginRight: 12 },
    rowLabelStrong: { color: colors.textPrimary, fontWeight: '700' },
    rowValue: { fontSize: 13, color: colors.textSecondary, fontWeight: '600' },
    rowValueStrong: { fontSize: 15, color: colors.incomeStrong, fontWeight: '800' },

    safeHarbor: { fontSize: 12, color: colors.textSecondary, lineHeight: 17, marginBottom: 12, fontStyle: 'italic' },

    paidBtn: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
    paidBtnTxt: { fontSize: 15, fontWeight: '700', color: colors.accentText },
    payBtn: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.accent, borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 8 },
    payBtnTxt: { fontSize: 14, fontWeight: '600', color: colors.accent },

    disclaimer: { fontSize: 11, color: colors.textFaint, lineHeight: 16, marginTop: 16 },
    safeNote: { fontSize: 11, color: colors.textFaint, lineHeight: 16, marginTop: 6 },
    closeBtn: { paddingVertical: 14, alignItems: 'center', marginTop: 6 },
    closeTxt: { fontSize: 14, color: colors.textFaint, fontWeight: '500' },
  });
}
