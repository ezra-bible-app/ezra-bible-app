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

const i18nHelper = require('../../helpers/i18n_helper.js');
const swordModuleHelper = require('../../helpers/sword_module_helper.js');
const { getPlatform } = require('../../helpers/ezra_helper.js');

/**
 * Provides tool panels with access to verse selection, SWORD module, tab, localization, and clipboard operations.
 * Functions forward to existing application dependencies, preserving their results and errors.
 *
 * @module tool_panel_context
 * @category Component
 */
/**
 * Copies plain text and HTML to the platform clipboard.
 * Cordova copies the plain-text representation only.
 *
 * @param {string} text - Plain-text content.
 * @param {string} html - HTML representation of the content.
 * @returns {Promise<void>|undefined} The platform's return value.
 */
module.exports.copyToClipboard = function(text, html) {
  return getPlatform().copyToClipboard(text, html);
};

/**
 * Gets the chapter-verse separator for a module's language, falling back to
 * the current application separator when no module is supplied or lookup fails.
 *
 * @param {string} [moduleCode] - SWORD module code.
 * @returns {Promise<string>} The reference separator.
 */
module.exports.getReferenceSeparator = async function(moduleCode=undefined) {
  return i18nHelper.getReferenceSeparator(moduleCode);
};

/**
 * Gets the selected tab or the tab at the requested index.
 * An index beyond the available tabs resolves to the last tab.
 *
 * @param {number} [index] - Tab index; defaults to the selected tab.
 * @returns {Tab|undefined} The tab, or undefined if no tab exists at that index.
 */
module.exports.getTab = function(index=undefined) {
  return app_controller.tab_controller.getTab(index);
};

/**
 * Gets the selected tab index, defaulting to zero when no selection is available.
 *
 * @returns {number} The selected tab index.
 */
module.exports.getSelectedTabIndex = function() {
  return app_controller.tab_controller.getSelectedTabIndex();
};

/**
 * Checks whether the verse selection component has been initialized.
 *
 * @returns {boolean} Whether the component is available.
 */
module.exports.hasVerseSelection = function() {
  return app_controller.verse_selection != null;
};

/**
 * Gets the current collection of selected verse box elements.
 *
 * @returns {HTMLElement[]|jQuery} The selection's existing array or jQuery collection.
 */
module.exports.getSelectedVerseBoxes = function() {
  return app_controller.verse_selection.getSelectedVerseBoxes();
};

/**
 * Gets the display text for the current verse selection.
 *
 * @param {string} [selectedVerseDisplayText] - Optional predefined display text.
 * @param {boolean} [useShortBookTitles=false] - Whether to use short book titles.
 * @returns {Promise<string|undefined>} The selection label text, if available.
 */
module.exports.getSelectedVerseLabelText = async function(selectedVerseDisplayText=undefined, useShortBookTitles=false) {
  return app_controller.verse_selection.getSelectedVerseLabelText(selectedVerseDisplayText, useShortBookTitles);
};

/**
 * Gets the distinct short book codes represented in the current selection.
 *
 * @returns {string[]} Book codes in the order they appear in the selection.
 */
module.exports.getSelectedBooks = function() {
  return app_controller.verse_selection.getSelectedBooks();
};

/**
 * Retrieves verses from a book in a local SWORD module.
 *
 * @param {string} moduleCode - SWORD module code.
 * @param {string} bookCode - Short book code.
 * @param {number} [startVerseNr=-1] - Absolute verse number within the book; -1 uses the default start.
 * @param {number} [verseCount=-1] - Number of verses to retrieve; -1 uses the default count.
 * @returns {Promise<Object[]>} Verse objects, including chapter, verseNr and content.
 */
module.exports.getBookText = async function(moduleCode, bookCode, startVerseNr=-1, verseCount=-1) {
  return ipcNsi.getBookText(moduleCode, bookCode, startVerseNr, verseCount);
};

/**
 * Retrieves the chapter count for a book from the SWORD IPC cache.
 *
 * @param {string} moduleCode - SWORD module code.
 * @param {string} bookCode - Short book code.
 * @returns {Promise<number>} The number of chapters.
 */
module.exports.getBookChapterCount = async function(moduleCode, bookCode) {
  return ipcNsi.getBookChapterCount(moduleCode, bookCode);
};

/**
 * Retrieves verse counts for all chapters of a book from the SWORD IPC cache.
 *
 * @param {string} moduleCode - SWORD module code.
 * @param {string} bookCode - Short book code.
 * @returns {Promise<number[]>} The chapter verse counts.
 */
module.exports.getAllChapterVerseCounts = async function(moduleCode, bookCode) {
  return ipcNsi.getAllChapterVerseCounts(moduleCode, bookCode);
};

/**
 * Retrieves metadata for a locally installed SWORD module.
 *
 * @param {string} moduleCode - SWORD module code.
 * @returns {Promise<Object|undefined>} The module metadata, or undefined if unavailable.
 */
module.exports.getLocalModule = async function(moduleCode) {
  return ipcNsi.getLocalModule(moduleCode);
};

/**
 * Checks whether a SWORD module can be read.
 *
 * @param {string} moduleCode - SWORD module code.
 * @returns {Promise<boolean>} Whether the module is readable.
 */
module.exports.isModuleReadable = async function(moduleCode) {
  return ipcNsi.isModuleReadable(moduleCode);
};

/**
 * Retrieves a Strong's entry by key.
 *
 * @param {string} strongsKey - Strong's key for the entry.
 * @returns {Promise<Object>} The Strong's entry.
 */
module.exports.getStrongsEntry = async function(strongsKey) {
  return ipcNsi.getStrongsEntry(strongsKey);
};

/**
 * Retrieves the raw text of a SWORD module entry.
 *
 * @param {string} moduleCode - SWORD module code.
 * @param {string} key - Entry key.
 * @param {boolean} [processImages=false] - Whether to process image URLs for the platform.
 * @returns {Promise<string|undefined>} Entry text, or undefined if no entry exists.
 */
module.exports.getRawModuleEntry = async function(moduleCode, key, processImages=false) {
  return ipcNsi.getRawModuleEntry(moduleCode, key, processImages);
};

/**
 * Retrieves the keys of a dictionary module.
 *
 * @param {string} moduleCode - SWORD dictionary module code.
 * @returns {Promise<string[]>} The dictionary entry keys.
 */
module.exports.getDictModuleKeys = async function(moduleCode) {
  return ipcNsi.getDictModuleKeys(moduleCode);
};

/**
 * Retrieves a SWORD module entry by reference.
 *
 * @param {string} moduleCode - SWORD module code.
 * @param {string} key - Entry reference.
 * @returns {Promise<Object>} The entry object; its content is empty if the entry does not exist.
 */
module.exports.getReferenceText = async function(moduleCode, key) {
  return ipcNsi.getReferenceText(moduleCode, key);
};

/**
 * Maps an OSIS verse reference between SWORD module versifications.
 *
 * @param {string} sourceOsisRef - Reference in the source module's versification.
 * @param {string} sourceModuleName - Source SWORD module code.
 * @param {string} targetModuleName - Target SWORD module code.
 * @param {boolean} [allowRange=false] - Whether a mapped range may be returned.
 * @returns {Promise<string>} The mapped OSIS reference.
 */
module.exports.mapVerseReference = async function(sourceOsisRef, sourceModuleName, targetModuleName, allowRange=false) {
  return ipcNsi.mapVerseReference(sourceOsisRef, sourceModuleName, targetModuleName, allowRange);
};

/**
 * Checks whether a SWORD module is displayed right-to-left.
 *
 * @param {string} moduleId - SWORD module code.
 * @returns {Promise<boolean>} The module's direction flag, or false if it is not found.
 */
module.exports.moduleIsRTL = async function(moduleId) {
  return swordModuleHelper.moduleIsRTL(moduleId);
};

/**
 * Retrieves locally installed SWORD modules of the requested type.
 *
 * @param {string} [moduleType='BIBLE'] - Module type: BIBLE, DICT or COMMENTARY.
 * @returns {Promise<Object[]>} Module objects, including their name and description.
 */
module.exports.getAllLocalModules = async function(moduleType='BIBLE') {
  return ipcNsi.getAllLocalModules(moduleType);
};

/**
 * Retrieves the codes of locally installed SWORD modules of the requested type.
 *
 * @param {string} [moduleType='BIBLE'] - Module type: BIBLE, DICT or COMMENTARY.
 * @returns {Promise<string[]>} Module codes.
 */
module.exports.getAllLocalModuleIds = async function(moduleType='BIBLE') {
  return ipcNsi.getAllLocalModuleIds(moduleType);
};
