/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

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

const VerseBox = require('./ui_models/verse_box.js');
const VerseReferenceHelper = require('./helpers/verse_reference_helper.js');
const swordModuleHelper = require('./helpers/sword_module_helper.js');
const i18nHelper = require('./helpers/i18n_helper.js');
const eventController = require('./controllers/event_controller.js');

const MODULE_TYPES = ['BIBLE', 'DICT', 'COMMENTARY'];
const SELECTION_EVENTS = [
  'on-verses-selected',
  'on-tab-selected',
  'on-translation1-changed',
  'on-translation2-changed',
  'on-all-translations-removed',
  'on-locale-changed'
];
const SNAPSHOT_ATTEMPTS = 3;

/**
 * @typedef {Object} AppContextReference
 * @property {'verse'|'book-note'|'unknown'} kind
 * @property {string|null} book Book short title.
 * @property {string|null} referenceId Existing verse reference ID.
 * @property {number|null} absoluteVerseNumber Source book-relative verse number.
 * @property {number|null} chapter
 * @property {number|null} verseNumber
 * @property {string|null} referenceText Displayed source reference.
 */

/**
 * @typedef {Object} AppContextSelectionSnapshot
 * @property {number} tabIndex Current tab index at capture time.
 * @property {string} sourceTranslationId
 * @property {AppContextReference[]} verses Ordered selection, including duplicates.
 * @property {string|null|undefined} label Existing localized selection label, or null if empty.
 */

/**
 * @typedef {Object} AppContext
 * @property {Object} selection
 * @property {function(): Promise<AppContextSelectionSnapshot|null>} selection.getSnapshot
 * @property {function(function(): (void|Promise<void>)): function(): void} selection.onChange
 * @property {Object} modules
 * @property {function('BIBLE'|'DICT'|'COMMENTARY'): Promise<Array<{name: string, description: string}>>} modules.listInstalled
 * @property {function(string): Promise<{isRightToLeft: boolean, referenceSeparator: string}>} modules.getPresentation
 * @property {function(string, string, AppContextReference): Promise<{chapter: number, verseNumber: number, content: string}|null>} modules.getMappedBibleVerse
 */

function captureSelection(getTabController, getVerseSelection) {
  const tabs = getTabController();
  const tab = tabs.getTab();
  if (tab == null) {
    return null;
  }

  const selection = getVerseSelection();
  const elements = Array.from(selection.getSelectedVerseBoxes());
  return {
    tab,
    tabIndex: tabs.getSelectedTabIndex(),
    sourceTranslationId: tab.getBibleTranslationId(),
    selection,
    elements,
    values: elements.map((element) => {
      const verse = new VerseBox(element);
      return {
        bookNote: verse.isBookNoteVerse(),
        book: verse.getBibleBookShortTitle(),
        referenceId: verse.getVerseReferenceId(),
        absoluteVerseNumber: verse.getAbsoluteVerseNumber(),
        referenceText: verse.getReference()
      };
    })
  };
}

function sameSelection(a, b) {
  return a !== null && b !== null &&
    a.tab === b.tab && a.tabIndex === b.tabIndex &&
    a.sourceTranslationId === b.sourceTranslationId &&
    a.selection === b.selection && a.elements.length === b.elements.length &&
    a.elements.every((element, index) => element === b.elements[index]) &&
    JSON.stringify(a.values) === JSON.stringify(b.values);
}

function createReference(value, separator) {
  const parts = value.referenceText == null ? [] : value.referenceText.split(separator);
  const chapter = parts.length === 2 ? parseInt(parts[0], 10) : NaN;
  const verseNumber = parts.length === 2 ? parseInt(parts[1], 10) : NaN;
  const valid = value.book && Number.isFinite(value.absoluteVerseNumber) &&
    Number.isFinite(chapter) && Number.isFinite(verseNumber);
  return {
    kind: value.bookNote ? 'book-note' : (valid ? 'verse' : 'unknown'),
    book: value.book,
    referenceId: value.referenceId,
    absoluteVerseNumber: Number.isFinite(value.absoluteVerseNumber) ? value.absoluteVerseNumber : null,
    chapter: Number.isFinite(chapter) ? chapter : null,
    verseNumber: Number.isFinite(verseNumber) ? verseNumber : null,
    referenceText: value.referenceText
  };
}

/**
 * Create an application context without taking ownership of application controllers.
 *
 * @param {Object} dependencies
 * @param {function(): Object} dependencies.getTabController Current tab controller accessor.
 * @param {function(): Object} dependencies.getVerseSelection Current selection accessor.
 * @param {Object} dependencies.nsi Frontend SWORD IPC client.
 * @returns {AppContext} Selection and module capabilities; see DESIGN.md for their contracts.
 */
function createAppContext({ getTabController, getVerseSelection, nsi }) {
  const referenceHelper = new VerseReferenceHelper(nsi);

  /** @returns {Promise<AppContextSelectionSnapshot|null>} */
  async function getSnapshot() {
    let revision = 0;
    const subscriptions = SELECTION_EVENTS.map((event) =>
      eventController.subscribe(event, () => { revision++; })
    );
    try {
      for (let attempt = 0; attempt < SNAPSHOT_ATTEMPTS; attempt++) {
        const startRevision = revision;
        const captured = captureSelection(getTabController, getVerseSelection);
        if (captured === null) {
          return null;
        }
        let separator;
        let label;
        try {
          separator = await i18nHelper.getReferenceSeparator(captured.sourceTranslationId);
          label = captured.elements.length ? await captured.selection.getSelectedVerseLabelText() : null;
        } catch (error) {
          if (revision !== startRevision || !sameSelection(captured, captureSelection(getTabController, getVerseSelection))) {
            continue;
          }
          throw error;
        }
        const current = captureSelection(getTabController, getVerseSelection);
        if (revision === startRevision && sameSelection(captured, current)) {
          return {
            tabIndex: captured.tabIndex,
            sourceTranslationId: captured.sourceTranslationId,
            verses: captured.values.map((value) => createReference(value, separator)),
            label
          };
        }
      }
      throw new Error('Unable to capture a stable selection snapshot');
    } finally {
      subscriptions.forEach((subscription) => subscription.remove());
    }
  }

  /**
   * @param {function(): (void|Promise<void>)} callback
   * @returns {function(): void} Idempotent unsubscribe function.
   */
  function onChange(callback) {
    const subscriptions = SELECTION_EVENTS.map((event) => eventController.subscribe(event, () => {
      try {
        const result = callback();
        if (result && typeof result.then === 'function') {
          result.catch((error) => console.error('AppContext selection callback failed:', error));
        }
      } catch (error) {
        console.error('AppContext selection callback failed:', error);
      }
    }));
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }

  /**
   * @param {'BIBLE'|'DICT'|'COMMENTARY'} type IPC module category.
   * @returns {Promise<Array<{name: string, description: string}>>}
   */
  async function listInstalled(type) {
    if (!MODULE_TYPES.includes(type)) {
      throw new Error(`Unsupported module type: ${type}`);
    }
    const modules = await nsi.getAllLocalModules(type);
    return modules.map((module) => ({ name: module.name, description: module.description }));
  }

  /**
   * @param {string} moduleId
   * @returns {Promise<{isRightToLeft: boolean, referenceSeparator: string}>}
   */
  async function getPresentation(moduleId) {
    if (typeof moduleId !== 'string' || !moduleId) {
      throw new Error('A module ID is required');
    }
    const isRightToLeft = await swordModuleHelper.moduleIsRTL(moduleId);
    const referenceSeparator = await i18nHelper.getReferenceSeparator(moduleId);
    return { isRightToLeft, referenceSeparator };
  }

  /**
   * @param {string} sourceTranslationId
   * @param {string} targetTranslationId
   * @param {AppContextReference} reference
   * @returns {Promise<{chapter: number, verseNumber: number, content: string}|null>}
   */
  async function getMappedBibleVerse(sourceTranslationId, targetTranslationId, reference) {
    if (typeof sourceTranslationId !== 'string' || !sourceTranslationId ||
        typeof targetTranslationId !== 'string' || !targetTranslationId ||
        !reference || reference.kind !== 'verse' || !reference.book ||
        !Number.isFinite(reference.absoluteVerseNumber) ||
        !Number.isFinite(reference.chapter) || !Number.isFinite(reference.verseNumber)) {
      throw new Error('Source and target translations and a valid verse reference are required');
    }
    const absoluteVerseNumber = await referenceHelper.getMappedAbsoluteVerseNumber(
      sourceTranslationId, targetTranslationId, reference.book,
      reference.absoluteVerseNumber, reference.chapter, reference.verseNumber
    );
    if (!Number.isFinite(absoluteVerseNumber)) {
      throw new Error('Unable to map the Bible verse');
    }
    const verses = await nsi.getBookText(targetTranslationId, reference.book, absoluteVerseNumber, 1);
    if (!Array.isArray(verses)) {
      throw new Error('Invalid Bible verse response');
    }
    const verse = verses[0];
    if (verse == null || verse.content === '') {
      return null;
    }
    if (typeof verse.content !== 'string') {
      throw new Error('Invalid Bible verse content');
    }
    return { chapter: verse.chapter, verseNumber: verse.verseNr, content: verse.content };
  }

  return {
    selection: { getSnapshot, onChange },
    modules: { listInstalled, getPresentation, getMappedBibleVerse }
  };
}

module.exports = createAppContext;
