// LocaleProvider (brief 10).
//
// Its ONLY job is to re-render React components when the app language
// changes. The actual lookup (t/tIn) lives in ./index and reads a
// module-level `currentLocale`, so non-React callers (parsers, categories,
// quarterlyReminders) keep working; this provider keeps that module value
// in sync with the persisted pref and pushes a re-render on a switch.
//
// Consumers: SettingsScreen (the Idioma chips) and OnboardingScreen (the
// quiet EN affordance) call useLocale().setLocale to flip it. MainApp
// keys its navigator on the locale so mounted screens pick up the new
// strings (see App.js).

import React, { createContext, useContext, useEffect, useState } from 'react';
import { setLocale as setModuleLocale, getLocale, DEFAULT_LOCALE } from './index';
import { getSettings, setAppLocale as persistAppLocale } from '../utils/settings';

var LocaleContext = createContext({
  locale: DEFAULT_LOCALE,
  setLocale: function() {},
});

export function LocaleProvider({ children }) {
  // Seed from the module value (already DEFAULT_LOCALE at load) and hydrate
  // from settings on mount. Setting the module locale BEFORE first paint
  // isn't possible (settings read is async), but the default is Spanish —
  // the brand default — so there's no wrong-language flash.
  var [locale, setLocaleState] = useState(getLocale());

  useEffect(function() {
    getSettings().then(function(cfg) {
      if (cfg && cfg.appLocale && cfg.appLocale !== locale) {
        setModuleLocale(cfg.appLocale);
        setLocaleState(cfg.appLocale);
      }
    });
  }, []);

  var setLocale = function(next) {
    setModuleLocale(next);   // module-level, so plain-module t() callers pick it up
    setLocaleState(next);    // re-render the React tree
    persistAppLocale(next);  // fire-and-forget write (serialized in settings.js)
  };

  return (
    <LocaleContext.Provider value={{ locale: locale, setLocale: setLocale }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
