/* This file is part of Ezra Bible App.

   Copyright (C) 2019 - 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

function renderVerseContext(container, verseText) {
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
  text.querySelectorAll('sup.strongs').forEach(element => element.remove());
  text.querySelectorAll('.strongs-hl').forEach(element => element.classList.remove('strongs-hl'));
  if (verseText.closest('.verse-list-rtl')) {
    text.dir = 'rtl';
  }
  container.appendChild(text);
}

module.exports = { renderVerseContext };
