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
 * Provides tool panels with access to verse selection and SWORD module operations.
 * Methods forward directly to the injected instances, preserving their results and errors.
 *
 * @category Component
 */
class ToolPanelContext {
  /**
   * @param {VerseSelection} verseSelection - The existing verse selection component.
   * @param {IpcNsi} ipcNsi - The existing frontend SWORD IPC interface.
   */
  constructor(verseSelection, ipcNsi) {
    this.verseSelection = verseSelection;
    this.ipcNsi = ipcNsi;
  }

  /**
   * Gets the current collection of selected verse box elements.
   *
   * @returns {HTMLElement[]|jQuery} The selection's existing array or jQuery collection.
   */
  getSelectedVerseBoxes() {
    return this.verseSelection.getSelectedVerseBoxes();
  }

  /**
   * Gets the display text for the current verse selection.
   *
   * @param {string} [selectedVerseDisplayText] - Optional predefined display text.
   * @param {boolean} [useShortBookTitles=false] - Whether to use short book titles.
   * @returns {Promise<string|undefined>} The selection label text, if available.
   */
  getSelectedVerseLabelText(selectedVerseDisplayText=undefined, useShortBookTitles=false) {
    return this.verseSelection.getSelectedVerseLabelText(selectedVerseDisplayText, useShortBookTitles);
  }

  /**
   * Gets the distinct short book codes represented in the current selection.
   *
   * @returns {string[]} Book codes in the order they appear in the selection.
   */
  getSelectedBooks() {
    return this.verseSelection.getSelectedBooks();
  }

  /**
   * Retrieves verses from a book in a local SWORD module.
   *
   * @param {string} moduleCode - SWORD module code.
   * @param {string} bookCode - Short book code.
   * @param {number} [startVerseNr=-1] - Absolute verse number within the book; -1 uses the default start.
   * @param {number} [verseCount=-1] - Number of verses to retrieve; -1 uses the default count.
   * @returns {Promise<Object[]>} Verse objects, including chapter, verseNr and content.
   */
  getBookText(moduleCode, bookCode, startVerseNr=-1, verseCount=-1) {
    return this.ipcNsi.getBookText(moduleCode, bookCode, startVerseNr, verseCount);
  }

  /**
   * Retrieves locally installed SWORD modules of the requested type.
   *
   * @param {string} [moduleType='BIBLE'] - Module type: BIBLE, DICT or COMMENTARY.
   * @returns {Promise<Object[]>} Module objects, including their name and description.
   */
  getAllLocalModules(moduleType='BIBLE') {
    return this.ipcNsi.getAllLocalModules(moduleType);
  }

  /**
   * Retrieves the codes of locally installed SWORD modules of the requested type.
   *
   * @param {string} [moduleType='BIBLE'] - Module type: BIBLE, DICT or COMMENTARY.
   * @returns {Promise<string[]>} Module codes.
   */
  getAllLocalModuleIds(moduleType='BIBLE') {
    return this.ipcNsi.getAllLocalModuleIds(moduleType);
  }
}

module.exports = ToolPanelContext;
