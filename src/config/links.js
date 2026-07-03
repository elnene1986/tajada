// Public URLs, in one place so they're swappable without hunting.
//
// PREPARER_URL is the destination of the PDF footer attribution line
// (brief 09) and the "para preparadores" landing page. It points at the
// live GitHub Pages site today; when tajada.app is registered, change
// this ONE constant to https://tajada.app/preparadores and both the
// footer and any future in-app link follow. (Decision log B4, 2026-07-01.)
export var PREPARER_URL = 'https://elnene1986.github.io/tajada/';

// Public info pages, served from GitHub Pages today (see B4). Surfaced
// from the Settings screen; swap the host here if the domain moves.
export var PRIVACY_URL = 'https://elnene1986.github.io/tajada/privacy';
export var SUPPORT_URL = 'https://elnene1986.github.io/tajada/support';

// IRS Direct Pay — where the user actually pays an estimated installment
// (brief 07). Tajada never moves money; this is a link-out only.
export var IRS_DIRECT_PAY_URL = 'https://www.irs.gov/payments/direct-pay';
