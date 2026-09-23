// Tajada brand definition (Spanish). Re-exported by src/brand/index.js.
// `colors` is the token set that src/theme/index.js exposes.

export default {
  id: 'tajada',
  displayName: 'Tajada',
  subBrand: '', // no "for Creators" sub-brand line in the Tajada system
  tagline: 'Tu tajada. Limpia, contada, tuya.',

  // Which mark <BrandLogo /> renders (Phase 4) — saffron wedge glyph.
  logoVariant: 'tajada',

  // Identity used by app.config.js (Phase 2). New, separate store entry.
  bundleId: 'com.pablovarona.tajada',
  scheme: 'tajada',

  // Default UI language. Spanish is the brand default; the runtime locale
  // (and the es/en toggle, brief 10) lives in settings + src/i18n, not here.
  locale: 'es',

  supportEmail: 'tajada.soporte@gmail.com',

  // ===================================================================
  // PLACEHOLDER PALETTE — DESIGN REVIEW NEEDED
  // -------------------------------------------------------------------
  // The Tajada v.02 brand kit defines only 3 colors (paper / ink /
  // saffron). The app's working screens need ~30 functional colors
  // (income vs expense vs excluded, five badge styles, status, etc.).
  // The hero/identity tokens below are real brand values. Everything
  // from `income` downward is a best-effort warm-palette PLACEHOLDER
  // and should be reviewed by a designer before Tajada ships.
  // SplitLedger's values are unaffected — see splitledger.js.
  // ===================================================================
  colors: {
    // — Hero surface — Tajada's landing / onboarding / error are light paper.
    heroBg:        '#F2E9D8', // paper
    heroText:      '#14100C', // ink
    heroTextMuted: '#4A3F32', // ink-soft
    heroTextFaint: '#8A7C66', // ink-faint
    heroTextLabel: '#8A7C66', // ink-faint
    heroTextDim:   '#A89A80', // faded ink
    heroCtaSub:    '#4A3F32', // ink-soft (sits on the saffron CTA)
    heroChip:      'rgba(20,16,12,0.05)',

    // — Working light surfaces.
    screenBg:      '#F2E9D8', // paper
    card:          '#F9F3E4', // paper-card
    cardBorder:    '#D4C9AE', // rule
    chipBg:        '#E8DDC4', // paper-deep

    // — Text on light surfaces.
    textPrimary:   '#14100C', // ink
    textSecondary: '#4A3F32', // ink-soft
    textFaint:     '#8A7C66', // ink-faint
    neutralStrong: '#2A2218',
    neutralMid:    '#4A3F32',

    // — Primary accent. Tajada has no blue; info maps to warm neutral.
    accent:        '#C99A2C', // saffron
    accentSoft:    '#DAB152', // saffron-soft
    accentText:    '#14100C', // ink — legible on saffron
    infoBg:        '#E8DDC4', // PLACEHOLDER
    infoText:      '#4A3F32', // PLACEHOLDER
    profitDeep:    '#14100C', // PLACEHOLDER

    // — Strong dark UI (tabs, primary dark buttons) — dark in BOTH brands.
    strongBtn:     '#14100C', // ink
    strongBtnText: '#F2E9D8', // paper

    // — Income — business credit. PLACEHOLDER (saffron family).
    income:        '#C99A2C',
    incomeDeep:    '#A87E1F',
    incomeStrong:  '#6E5414',
    incomeLabel:   '#8A6A1A',
    incomeBg:      '#F3E7C9',
    incomeBgSoft:  '#F6EED6',
    incomeBorder:  '#DFC98C',
    incomeCheck:   '#C99A2C',

    // — Expense — business debit. PLACEHOLDER (warm brick family).
    expense:       '#B3402E',
    expenseDeep:   '#8F3324',
    expenseLabel:  '#6E2A1F',
    expenseBg:     '#F0DDD6',
    expenseBorder: '#DFB9AC',

    // — Expense rows in Review's expenses tab. PLACEHOLDER (sienna family).
    expenseTab:       '#A85A2E',
    expenseTabStrong: '#7E4322',
    expenseTabBg:     '#EFE0D2',
    expenseTabBorder: '#D9BE9F',

    // — Excluded / personal (greyed out). PLACEHOLDER.
    excludedBg:     '#E8DDC4',
    excludedBorder: '#D4C9AE',
    excludedCheck:  '#A89A80',
    excludedText:   '#8A7C66',

    // — Badges. PLACEHOLDER.
    recurringBg:   '#E8DDC4',
    recurringText: '#4A3F32',
    categoryBg:    '#EDE4D0',
    categoryText:  '#6E5414',
    ruleBg:        '#F3E7C9',
    ruleText:      '#8A6A1A',

    // — Status. PLACEHOLDER — Tajada brand defines no warning/error color.
    warning:    '#B5862A',
    danger:     '#B3402E',
    dangerText: '#FFFFFF',

    // — Toast / scrim.
    toastBg:   '#14100C', // ink
    toastText: '#F2E9D8', // paper
    scrim:     'rgba(0,0,0,0.5)',
  },

  // ===================================================================
  // DARK PALETTE (brief 11) — warm near-black, gold tuned up.
  // -------------------------------------------------------------------
  // Mirrors EVERY key in `colors` above (a missing key would render as
  // an undefined color). Surfaces are a warm near-black family (NOT pure
  // black, NOT blue) so gold reads rich and the app stays dignified.
  // Gold is bumped in luminance to pass contrast on dark surfaces; any
  // token used as TEXT on a card (incomeStrong, expenseDeep, *Label) is
  // lightened, since the light values are dark-on-light and would vanish.
  // The PDF and the brief-06 share card do NOT use these — they stay
  // canonically light (see SummaryScreen PDF string / ShareSummaryCard).
  // ===================================================================
  colorsDark: {
    // — Hero surface — dark in dark mode.
    heroBg:        '#16130D', // warm near-black
    heroText:      '#F2E9D8', // paper
    heroTextMuted: '#C7B9A0',
    heroTextFaint: '#9A8C74',
    heroTextLabel: '#9A8C74',
    heroTextDim:   '#8A7C66',
    heroCtaSub:    '#4A3F32', // ink-soft (sits on the saffron CTA, still gold)
    heroChip:      'rgba(242,233,216,0.07)',

    // — Working dark surfaces.
    screenBg:      '#16130D', // warm near-black
    card:          '#211C14', // lifted warm
    cardBorder:    '#38301F',
    chipBg:        '#2A2418',

    // — Text on dark surfaces.
    textPrimary:   '#F2E9D8', // paper
    textSecondary: '#C7B9A0',
    textFaint:     '#9A8C74',
    neutralStrong: '#E4D8C2',
    neutralMid:    '#C7B9A0',

    // — Primary accent. Saffron, tuned up for contrast on dark.
    accent:        '#E0B24E',
    accentSoft:    '#F0C766',
    accentText:    '#16130D', // dark ink — legible on the brighter gold
    infoBg:        '#2A2418',
    infoText:      '#C7B9A0',
    profitDeep:    '#F2E9D8',

    // — Strong UI button. Light-on-dark so it stays prominent.
    strongBtn:     '#EFE7D6',
    strongBtnText: '#16130D',

    // — Income — business credit (gold family). Text tokens lightened.
    income:        '#E0B24E',
    incomeDeep:    '#C99A2C',
    incomeStrong:  '#F0C766', // headline text on dark cards → light gold
    incomeLabel:   '#E6C05E',
    incomeBg:      '#2E2614',
    incomeBgSoft:  '#241F13',
    incomeBorder:  '#4A3E22',
    incomeCheck:   '#E0B24E', // the gold check stays vivid

    // — Expense — business debit (brick). Text tokens lightened.
    expense:       '#E07254',
    expenseDeep:   '#E88A70',
    expenseLabel:  '#EC9C84',
    expenseBg:     '#2E1B15',
    expenseBorder: '#4C2A20',

    // — Expense rows in Review's expenses tab (sienna).
    expenseTab:       '#D2864C',
    expenseTabStrong: '#E3A468',
    expenseTabBg:     '#2C2015',
    expenseTabBorder: '#48331F',

    // — Excluded / personal (greyed out).
    excludedBg:     '#221D14',
    excludedBorder: '#38301F',
    excludedCheck:  '#6E6252',
    excludedText:   '#8A7C66',

    // — Badges.
    recurringBg:   '#2A2418',
    recurringText: '#C7B9A0',
    categoryBg:    '#2C2416',
    categoryText:  '#E6C05E',
    ruleBg:        '#2E2614',
    ruleText:      '#E6C05E',

    // — Status.
    warning:    '#E0B24E',
    danger:     '#E07254',
    dangerText: '#16130D',

    // — Toast / scrim.
    toastBg:   '#2E2820', // elevated warm-dark
    toastText: '#F2E9D8',
    scrim:     'rgba(0,0,0,0.6)',
  },
};
