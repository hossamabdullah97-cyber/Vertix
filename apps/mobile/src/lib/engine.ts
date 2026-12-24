/**
 * What the phone's JavaScript engine (Hermes) leaves out of Intl and this app
 * stands on: plural forms, "3 days ago", and lists in words. A browser has
 * them, so nothing seen there shows them missing; on a phone a screen that
 * used one without this failed to draw. Loaded before anything else (index.js).
 */
import '@formatjs/intl-locale/polyfill.js';
import '@formatjs/intl-pluralrules/polyfill.js';
import '@formatjs/intl-pluralrules/locale-data/en.js';
import '@formatjs/intl-pluralrules/locale-data/ar.js';
import '@formatjs/intl-relativetimeformat/polyfill.js';
import '@formatjs/intl-relativetimeformat/locale-data/en.js';
import '@formatjs/intl-relativetimeformat/locale-data/en-GB.js';
import '@formatjs/intl-relativetimeformat/locale-data/ar.js';
import '@formatjs/intl-listformat/polyfill.js';
import '@formatjs/intl-listformat/locale-data/en.js';
import '@formatjs/intl-listformat/locale-data/en-GB.js';
import '@formatjs/intl-listformat/locale-data/ar.js';
