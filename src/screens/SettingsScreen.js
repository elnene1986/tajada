// Settings screen — decision B3 + brief 11 (dark mode).
//
// Minimal home for the prefs later briefs need. Ships:
//   1. Effective tax rate for the "deducciones potenciales" counter
//      (brief 06) — three presets, persisted, with the disclaimer.
//   2. Apariencia — Sistema / Claro / Oscuro theme selector (brief 11).
//      Reads override + setOverride straight from the theme hook, which
//      owns the persistence (tajada_settings.json) and the live switch.
//   3. Info — app version, privacy/support links, Backup shortcut.

import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, ScrollView, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Constants from 'expo-constants';
import { getSettings, setEffectiveRate } from '../utils/settings';
import { RATE_PRESETS } from '../utils/deductions';
import { PRIVACY_URL, SUPPORT_URL } from '../config/links';
import { useTheme } from '../theme';
import { t } from '../i18n';

function pct(rate) { return Math.round(rate * 100); }

// Label for each theme mode. Keys added in es.json.
function themeLabel(mode) {
  return t('settings.theme' + mode.charAt(0).toUpperCase() + mode.slice(1));
}

export default function SettingsScreen({ navigation }) {
  var { colors, scheme, setOverride } = useTheme();
  var s = useMemo(function() { return makeStyles(colors); }, [colors]);
  var [rate, setRate] = useState(null);

  useFocusEffect(useCallback(function() {
    getSettings().then(function(cfg) { setRate(cfg.effectiveRate); });
  }, []));

  var chooseRate = function(preset) {
    setRate(preset); // optimistic — the write is fire-and-forget below
    setEffectiveRate(preset);
  };

  var version = (Constants.expoConfig && Constants.expoConfig.version)
    || (Constants.manifest && Constants.manifest.version)
    || '1.0.0';

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>

        {/* Effective-rate section — feeds the Home counter's savings
            estimate. Persisted immediately on tap. */}
        <Text style={s.sectionLabel}>{t('settings.rateTitle')}</Text>
        <Text style={s.sectionSub}>{t('settings.rateSub')}</Text>

        <View style={s.chipRow}>
          {RATE_PRESETS.map(function(preset) {
            var selected = rate !== null && Math.abs(rate - preset) < 0.0001;
            return (
              <TouchableOpacity
                key={preset}
                style={[s.chip, selected && s.chipOn]}
                onPress={function() { chooseRate(preset); }}
                activeOpacity={0.85}
              >
                <Text style={[s.chipTxt, selected && s.chipTxtOn]}>{pct(preset)}%</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={s.disclaimer}>{t('settings.rateDisclaimer')}</Text>

        {/* Appearance — Claro / Oscuro (brief 11; collapsed from three chips
            2026-07-02 per Pablo — "Sistema" was redundant with the default.
            Internally 'system' remains the fresh-install default: the app
            follows the device until the first explicit tap here, which
            persists a 'light'/'dark' override. The highlighted chip is the
            EFFECTIVE scheme, so pre-tap it already shows what you see. */}
        <Text style={[s.sectionLabel, { marginTop: 32 }]}>{t('settings.themeTitle')}</Text>
        <Text style={s.sectionSub}>{t('settings.themeSub')}</Text>

        <View style={s.chipRow}>
          {['light', 'dark'].map(function(mode) {
            var selected = scheme === mode;
            return (
              <TouchableOpacity
                key={mode}
                style={[s.chip, selected && s.chipOn]}
                onPress={function() { setOverride(mode); }}
                activeOpacity={0.85}
              >
                <Text style={[s.chipTxt, selected && s.chipTxtOn]}>{themeLabel(mode)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Info section — version, public pages, backup shortcut. */}
        <Text style={[s.sectionLabel, { marginTop: 32 }]}>{t('settings.infoTitle')}</Text>

        <TouchableOpacity style={s.infoRow} onPress={function() { navigation.navigate('Backup'); }} activeOpacity={0.7}>
          <Text style={s.infoRowText}>{t('settings.backupLink')}</Text>
          <Text style={s.infoRowChevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.infoRow} onPress={function() { Linking.openURL(PRIVACY_URL); }} activeOpacity={0.7}>
          <Text style={s.infoRowText}>{t('settings.privacyLink')}</Text>
          <Text style={s.infoRowChevron}>↗</Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.infoRow} onPress={function() { Linking.openURL(SUPPORT_URL); }} activeOpacity={0.7}>
          <Text style={s.infoRowText}>{t('settings.supportLink')}</Text>
          <Text style={s.infoRowChevron}>↗</Text>
        </TouchableOpacity>

        <Text style={s.version}>{t('settings.version', { version: version })}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.screenBg },
    sectionLabel: { fontSize: 10, color: colors.textFaint, letterSpacing: 1, textTransform: 'uppercase', fontWeight: '700', marginBottom: 6 },
    sectionSub: { fontSize: 13, color: colors.textSecondary, lineHeight: 18, marginBottom: 14 },
    chipRow: { flexDirection: 'row', marginBottom: 12 },
    chip: { flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginHorizontal: 4 },
    chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
    chipTxt: { fontSize: 16, fontWeight: '700', color: colors.textSecondary },
    chipTxtOn: { color: colors.accentText },
    disclaimer: { fontSize: 11, color: colors.textFaint, lineHeight: 16 },
    infoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 10, paddingVertical: 14, paddingHorizontal: 14, marginBottom: 8 },
    infoRowText: { fontSize: 14, color: colors.textPrimary, fontWeight: '500' },
    infoRowChevron: { fontSize: 16, color: colors.textFaint },
    version: { fontSize: 11, color: colors.textFaint, textAlign: 'center', marginTop: 18 },
  });
}
