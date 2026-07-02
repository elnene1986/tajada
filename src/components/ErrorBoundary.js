import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../theme';
import BrandLogo from './BrandLogo';
import { t } from '../i18n';

// The fallback UI is a function component so it can use the theme hook
// (a class error boundary can't). ErrorBoundary itself stays a class —
// only class components can be error boundaries.
function ErrorFallback({ onReset }) {
  var { colors } = useTheme();
  var s = useMemo(function() { return makeStyles(colors); }, [colors]);
  return (
    <View style={s.container}>
      <BrandLogo style={s.logoRow} />
      <Text style={s.title}>{t('error.title')}</Text>
      <Text style={s.sub}>{t('error.body')}</Text>
      <TouchableOpacity style={s.btn} onPress={onReset}>
        <Text style={s.btnTxt}>{t('error.retry')}</Text>
      </TouchableOpacity>
    </View>
  );
}

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
    this.reset = this.reset.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error: error };
  }

  reset() {
    this.setState({ hasError: false, error: null });
  }

  render() {
    if (this.state.hasError) {
      return <ErrorFallback onReset={this.reset} />;
    }
    return this.props.children;
  }
}

function makeStyles(colors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.heroBg, alignItems: 'center', justifyContent: 'center', padding: 32 },
    logoRow: { marginBottom: 24 },
    title: { fontSize: 22, fontWeight: '600', color: colors.heroText, marginBottom: 8 },
    sub: { fontSize: 14, color: colors.heroTextMuted, textAlign: 'center', lineHeight: 22, marginBottom: 32 },
    btn: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 40 },
    btnTxt: { fontSize: 15, fontWeight: '600', color: colors.accentText },
  });
}
