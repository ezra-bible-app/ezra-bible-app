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
 * Serializable verse identity passed from the frontend to database operations.
 * The underscore-prefixed fields are consumed directly by those operations.
 * A book-note verse identifies a book rather than an individual verse.
 *
 * @category UI Model
 */
class Verse {
  /**
   * Store the supplied identity without validation or versification conversion.
   * `_bibleBookId` is the lowercased short title, or null when it is absent.
   *
   * @param {?string} bibleBookShortTitle - SWORD book short title
   * @param {?number} absoluteVerseNr - Absolute verse number in the relevant versification
   * @param {?number} chapter
   * @param {?number} verseNr - Verse number within the chapter
   * @param {boolean} isBookNoteVerse - Whether this represents book-level notes
   */
  constructor(bibleBookShortTitle, absoluteVerseNr, chapter, verseNr, isBookNoteVerse) {
    this._bibleBookShortTitle = bibleBookShortTitle;
    this._bibleBookId = bibleBookShortTitle != null ? bibleBookShortTitle.toLowerCase() : null;
    this._absoluteVerseNr = absoluteVerseNr;
    this._chapter = chapter;
    this._verseNr = verseNr;
    this._isBookNoteVerse = isBookNoteVerse;
  }
}

module.exports = Verse;