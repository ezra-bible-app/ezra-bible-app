/* This file is part of Ezra Bible App.

   Copyright (C) 2019 - 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version.

   Ezra Bible App is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with Ezra Bible App. See the file LICENSE.
   If not, see <http://www.gnu.org/licenses/>. */


/**
 * Frontend utilities for locale-specific text, references and display data.
 *
 * Provides chapter and psalm labels, translations for a specified language,
 * localized dates and language names, with optional native language names.
 * Reference separators use the application's default or, when a module code is
 * supplied, the module language's translation when available.
 *
 * SWORD book-name translations and abbreviations are obtained through NSI IPC.
 * Translated SWORD strings are cached in memory by locale and original string;
 * abbreviations use the current tab's Bible translation and the current locale.
 * These helpers depend on the application's i18n controller, i18next and, where
 * applicable, the initialized frontend and IPC globals.
 *
 * @module i18NHelper
 * @category Utility
 */


const i18nController = require('../controllers/i18n_controller.js');
const languageMapper = require('../../lib/language_mapper.js');

// Per-locale in-memory cache for SWORD string translations.
// Keyed by locale code; each entry maps originalString -> translatedString.
// The cache is naturally bounded: there are only a small number of supported
// locales and a fixed set of SWORD strings (roughly the ~82 Bible book names).
const _swordTranslationCache = {};

module.exports.getReferenceSeparator = async function(moduleCode=undefined) {
  if (moduleCode == undefined) {
    
    return window.reference_separator;

  } else {
    var moduleReferenceSeparator = window.reference_separator;
    
    try {
      var localModule = await ipcNsi.getLocalModule(moduleCode);
      moduleReferenceSeparator = this.getSpecificTranslation(localModule.language, 'general.chapter-verse-separator');
    // eslint-disable-next-line no-empty
    } catch (e) {}
    
    return moduleReferenceSeparator;
  }
};

module.exports.getSwordTranslation = async function(originalString) {
  const locale = i18nController.getLocale();

  if (_swordTranslationCache[locale] === undefined) {
    _swordTranslationCache[locale] = {};
  }

  if (_swordTranslationCache[locale][originalString] !== undefined) {
    return _swordTranslationCache[locale][originalString];
  }

  const translation = await ipcNsi.getSwordTranslation(originalString, locale);
  _swordTranslationCache[locale][originalString] = translation;
  return translation;
};

module.exports.getBookAbbreviation = async function(bookCode) {
  var currentBibleTranslationId = app_controller.tab_controller.getTab().getBibleTranslationId();
  return await ipcNsi.getBookAbbreviation(currentBibleTranslationId, bookCode, i18nController.getLocale());
};

module.exports.getSpecificTranslation = function(lang, key) {
  var specificTranslation = i18n.t(key, { lng: lang }); // https://www.i18next.com/translation-function/essentials

  return specificTranslation;
};

module.exports.getChapterText = function(lang, bookCode="") {
  const locale = lang || i18nController.getLocale();
  const key = bookCode === 'Ps' ? "bible-browser.psalm" : "bible-browser.chapter";

  return this.getSpecificTranslation(locale, key);
};

module.exports.getPsalmTranslation = function(lang) {
  var language = lang || i18nController.getLocale();

  return this.getSpecificTranslation(language, 'bible-browser.psalm');
};

module.exports.getLocalizedDate = function(timestamp) {
  var locale = i18nController.getLocale();
  const normalized = typeof timestamp === 'string'
    ? timestamp.replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?) ([+-]\d{2}:\d{2})$/, '$1T$2$3')
    : timestamp;
  return new Date(Date.parse(normalized)).toLocaleDateString(locale);
};

/**
 * Function to get localized language name. Uses module:languageMapper.getLanguageName under the hood
 * @param {string} code 2-letter ISO 639-1 or 3-letter ISO 639-2/T  or 3-letter language code
 * @param {boolean} [includeNativeName=false] either to add an extra native name in parenthesis 
 * @param {string} [currentLocale=null] language code to return language name in (language name localization). If not provided uses current app locale
 * @returns {string} localized language name if available. Otherwise language name in default locale (English) or initial language code
 */
module.exports.getLanguageName = function(code, includeNativeName=false, currentLocale=null) {
  currentLocale = currentLocale || i18nController.getLocale();
  var localeName = languageMapper.getLanguageName(code, currentLocale);

  if (localeName) {
    const nativeLocaleName = includeNativeName && code !== currentLocale ? languageMapper.getLanguageName(code, code) : undefined;
    return localeName + (nativeLocaleName ? ` (${nativeLocaleName})` : '');
  }

  localeName = languageMapper.getLanguageName(code); // get locale name without localization

  return localeName || code;
};
