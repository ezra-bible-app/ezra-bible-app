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

function renderVerseContext(container, verseText, wordElement=null) {
  container.replaceChildren();

  if (!verseText) {
    return;
  }

  const verseBox = verseText.closest('.verse-box');
  if (!verseBox) {
    return;
  }

  const reference = verseBox.querySelector('.verse-reference-content');
  if (reference) {
    const referenceElement = document.createElement('strong');
    referenceElement.textContent = reference.textContent;
    container.appendChild(referenceElement);
  }

  const text = verseText.cloneNode(true);
  text.classList.remove('second-bible-text', 'strongs-current-verse');
  if (wordElement && verseText.contains(wordElement)) {
    const sourceWords = Array.from(verseText.querySelectorAll('w'));
    const wordIndex = sourceWords.indexOf(wordElement);
    if (wordIndex !== -1) {
      text.querySelectorAll('w')[wordIndex].classList.add('verse-context-strongs-hl');
    }
  }
  text.querySelectorAll('sup.strongs').forEach(element => element.remove());
  text.querySelectorAll('.sword-note, .sword-xref-marker, .sword-note-marker')
    .forEach(element => element.remove());
  text.querySelectorAll('.strongs-hl').forEach(element => element.classList.remove('strongs-hl'));
  if (verseText.closest('.verse-list-rtl')) {
    text.dir = 'rtl';
  }
  container.appendChild(text);
}

async function updateVerseContextReference(container, bookCode, isCurrent) {
  const reference = container.querySelector(':scope > strong');
  if (!reference || !bookCode) {
    return;
  }

  const bookName = bookCode === 'Ps'
    ? await i18nHelper.getPsalmTranslation()
    : await ipcDb.getBookTitleTranslation(bookCode);
  if (isCurrent() && container.contains(reference)) {
    const verseReference = reference.getAttribute('data-verse-reference') || reference.textContent;
    reference.setAttribute('data-verse-reference', verseReference);
    reference.textContent = `${bookName} ${verseReference}`;
  }
}

module.exports = { renderVerseContext, updateVerseContextReference };
