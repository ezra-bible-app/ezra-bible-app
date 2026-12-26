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

/* global iziToast, nodejs */
const verseListController = require('./verse_list_controller.js');
const VerseReferenceHelper = require('../helpers/verse_reference_helper.js');
const VerseBox = require('../ui_models/verse_box.js');
const eventController = require('./event_controller.js');
const { scrollElementInContainer } = require('../helpers/ezra_helper.js');

const SETTINGS_KEY = 'bibleSync';
const MAX_LIST_VERSES = 10000;
const defaults = {
  mode: 'audience', user: '', passphrase: '', newBookTab: 'current',
  showNavigationMessage: false, navigationDelay: 3
};
let settings = { ...defaults };
let enabled = false;
let running = false;
let generation = 0;
let speakers = new Map();
let decisions = new Map();
let pending = [];
let promptOpen = false;
let configOpen = false;
let promptSelection = new Map();
let saving = false;
let navigationQueue = Promise.resolve();
let navigationMessageSequence = 0;
let cancelNavigationMessage = null;
let featureGeneration = 0;

function isFeatureAvailable() {
  return document.documentElement.classList.contains('feature-ezraBibleSync');
}

function getNavigationDelay() {
  const delay = Number(settings.navigationDelay);
  return Number.isFinite(delay) && delay >= 1 && delay <= 60 ? delay : defaults.navigationDelay;
}

function showError(error) {
  console.error('BibleSync:', error);
  $('#bible-sync-status').text(i18n.t('bible-sync.error', { error: error.message }))
    .removeClass('bible-sync-status-running bible-sync-status-stopped')
    .addClass('bible-sync-status-error');
  iziToast.error({
    title: i18n.t('bible-sync.title'),
    message: $('<div>').text(error.message).html(),
    position: platformHelper.getIziPosition()
  });
}

function status() {
  $('#bible-sync-status').text(i18n.t(running ? 'bible-sync.running' : 'bible-sync.stopped'))
    .removeClass('bible-sync-status-running bible-sync-status-stopped bible-sync-status-error')
    .addClass(running ? 'bible-sync-status-running' : 'bible-sync-status-stopped');
  $('#bible-sync-toggle-label').text(i18n.t(enabled ? 'bible-sync.turn-off' : 'bible-sync.turn-on'));
  $('#bible-sync-toggle')
    .attr('aria-label', i18n.t(enabled ? 'bible-sync.turn-off' : 'bible-sync.turn-on'))
    .attr('aria-checked', String(enabled));
  const menuOption = document.getElementById('bibleSyncEnabledOption');
  if (menuOption) menuOption.checked = enabled;
}

function refreshSpeakers() {
  const container = $('#bible-sync-speakers').empty();
  $('#bible-sync-speaker-count').text(`(${speakers.size})`);
  $('#bible-sync-no-speakers').toggle(speakers.size === 0);
  for (const speaker of speakers.values()) {
    const row = $('<div class="bible-sync-speaker">');
    const checkbox = $('<input type="checkbox">').prop('checked', speaker.listening);
    checkbox.on('change', async () => {
      const listening = checkbox.prop('checked');
      checkbox.prop('disabled', true);
      try {
        await window.ipcBibleSync.setSpeakerListening(speaker.speakerId, listening);
        speaker.listening = listening;
        decisions.set(speaker.speakerId, speaker.listening);
        pending = pending.filter((id) => id !== speaker.speakerId);
        if (promptOpen) {
          if (pending.length === 0) $('#bible-sync-speaker-confirm').dialog('close');
          else renderPrompt();
        }
      } catch (error) {
        checkbox.prop('checked', speaker.listening);
        showError(error);
      } finally {
        checkbox.prop('disabled', false);
      }
    });
    row.append($('<label class="bible-sync-speaker-follow">')
      .append(checkbox)
      .append(createSpeakerInfo(speaker)));
    container.append(row);
  }
  fitDialog('#bible-sync-box');
}

function showSpeakersIfHidden() {
  if (!configOpen || speakers.size === 0) return;
  const box = document.getElementById('bible-sync-box');
  const firstSpeaker = document.querySelector('#bible-sync-speakers .bible-sync-speaker');
  const boxTop = box.getBoundingClientRect().top + box.clientTop;
  const speakerRect = firstSpeaker.getBoundingClientRect();
  if (speakerRect.bottom > boxTop + box.clientHeight) {
    scrollElementInContainer(box, firstSpeaker, speakerRect.height <= box.clientHeight);
  }
}

function fitDialog(selector) {
  const box = $(selector);
  if (platformHelper.isMobile() || platformHelper.isCordova() || !box.hasClass('ui-dialog-content') || !box.dialog('isOpen')) return;
  box.dialog('option', 'maxHeight', window.innerHeight - 30);
  box.dialog('option', 'position', { my: 'center', at: 'center', of: window });
}

function createSpeakerInfo(speaker) {
  const info = $('<span class="bible-sync-speaker-info">');
  if (speaker.user) info.append($('<span class="bible-sync-speaker-name">').text(speaker.user));
  const metadata = $('<span class="bible-sync-speaker-metadata">');
  for (const [key, value] of [
    ['application', speaker.application],
    ['device', speaker.device],
    ['address', speaker.address]
  ]) {
    if (!value) continue;
    metadata.append(
      $('<span class="bible-sync-speaker-metadata-item">')
        .append($('<span class="bible-sync-speaker-metadata-label">').text(i18n.t('bible-sync.' + key)))
        .append($('<span class="bible-sync-speaker-metadata-value">').text(value))
    );
  }
  if (metadata.children().length) info.append(metadata);
  return info;
}

async function formatNavigationReference(reference) {
  if (typeof reference !== 'string') return reference;
  const osisReference = /([1-3]?[A-Za-z]+)\.(\d+)(?:\.(\d+))?/g;
  const matches = [];
  let match;
  while ((match = osisReference.exec(reference)) !== null) matches.push(match);
  const bookTitles = await Promise.all(matches.map(async (osisMatch) => {
    const title = await ipcDb.getBookTitleTranslation(osisMatch[1]);
    return typeof title === 'string' && title ? title : osisMatch[1];
  }));
  let index = 0;
  return reference.replace(osisReference, (osis, book, chapter, verse) => {
    const title = bookTitles[index++];
    return `${title} ${chapter}${verse && Number(verse) !== 1 ? ':' + verse : ''}`;
  });
}

async function discovered(speaker) {
  if (!isFeatureAvailable() || !enabled || !running) return;
  if (!speaker || !speaker.speakerId || speakers.has(speaker.speakerId)) return;
  speakers.set(speaker.speakerId, speaker);
  refreshSpeakers();
  showSpeakersIfHidden();
  if (decisions.has(speaker.speakerId)) {
    const listening = decisions.get(speaker.speakerId);
    if (listening) {
      try {
        await window.ipcBibleSync.setSpeakerListening(speaker.speakerId, true);
        speaker.listening = true;
        refreshSpeakers();
      } catch (error) {
        showError(error);
      }
    }
    return;
  }
  pending.push(speaker.speakerId);
  promptNext();
}

function renderPrompt() {
  const container = $('#bible-sync-speaker-details').empty();
  for (const id of pending) {
    const speaker = speakers.get(id);
    if (!speaker) continue;
    const checkbox = $('<input type="checkbox">').prop('checked', promptSelection.get(id) !== false);
    checkbox.on('change', () => promptSelection.set(id, checkbox.prop('checked')));
    container.append($('<div class="bible-sync-speaker">')
      .append($('<label class="bible-sync-speaker-follow">')
        .append(checkbox)
        .append(createSpeakerInfo(speaker))));
  }
  fitDialog('#bible-sync-speaker-confirm');
}

function promptNext() {
  if (!isFeatureAvailable() || !enabled || !running || configOpen) return;
  if (promptOpen) {
    renderPrompt();
    return;
  }
  pending = pending.filter((id) => speakers.has(id));
  if (pending.length === 0) return;
  const currentGeneration = generation;
  promptOpen = true;
  promptSelection = new Map();
  let answered = false;
  renderPrompt();
  const answer = async (followSelected) => {
    answered = true;
    const ids = pending.filter((id) => speakers.has(id));
    const selection = promptSelection;
    pending = [];
    $('#bible-sync-speaker-confirm').dialog('close');
    if (currentGeneration !== generation) return;
    for (const id of ids) {
      const speaker = speakers.get(id);
      if (!speaker) continue;
      const listening = followSelected && selection.get(id) !== false;
      try {
        await window.ipcBibleSync.setSpeakerListening(id, listening);
        decisions.set(id, listening);
        speaker.listening = listening;
      } catch (error) {
        showError(error);
      }
    }
    if (currentGeneration === generation) refreshSpeakers();
  };
  const dialogOptions = uiHelper.getDialogOptions(Math.min(450, window.innerWidth - 30), null, true);
  dialogOptions.title = i18n.t('bible-sync.title');
  dialogOptions.modal = true;
  dialogOptions.resizable = dialogOptions.draggable;
  dialogOptions.dialogClass = 'ezra-dialog bible-sync-speaker-dialog';
  if (!platformHelper.isMobile() && !platformHelper.isCordova()) dialogOptions.dialogClass += ' bible-sync-config-dialog-desktop';
  dialogOptions.maxHeight = window.innerHeight - 30;
  dialogOptions.close = () => {
    if (!answered && currentGeneration === generation) {
      for (const id of pending) {
        if (speakers.has(id)) decisions.set(id, false);
      }
      pending = [];
    }
    promptOpen = false;
    setTimeout(promptNext, 0);
  };
  dialogOptions.buttons = [
    { text: i18n.t('bible-sync.follow'), click: () => answer(true) },
    { text: i18n.t('bible-sync.ignore'), click: () => answer(false) }
  ];
  $('#bible-sync-speaker-confirm').dialog(dialogOptions);
  uiHelper.fixDialogCloseIconOnCordova('bible-sync-speaker-dialog');
}

function clearSpeakers(clearDecisions) {
  generation++;
  if (cancelNavigationMessage) cancelNavigationMessage();
  speakers.clear();
  pending = [];
  if (clearDecisions) decisions.clear();
  if (promptOpen) $('#bible-sync-speaker-confirm').dialog('close');
  refreshSpeakers();
}

async function start() {
  if (!isFeatureAvailable()) throw new Error('BibleSync feature is disabled');
  clearSpeakers(false);
  const startGeneration = generation;
  const configuration = { ...settings };
  running = false;
  status();
  await window.ipcBibleSync.configure(configuration);
  if (startGeneration !== generation) return;
  running = configuration.mode !== 'off';
  status();
  if (running) {
    const snapshot = await window.ipcBibleSync.getSpeakers();
    if (startGeneration !== generation) return;
    for (const speaker of snapshot) await discovered(speaker);
  }
}

function onEvent(event) {
  if (!event || !isFeatureAvailable()) return;
  if (event.type === 'speaker') {
    discovered(event.payload).catch(showError);
  } else if (event.type === 'speakerRemoved') {
    speakers.delete(event.payload.speakerId);
    pending = pending.filter((id) => id !== event.payload.speakerId);
    refreshSpeakers();
    if (promptOpen) {
      if (pending.length === 0) $('#bible-sync-speaker-confirm').dialog('close');
      else renderPrompt();
    }
  } else if (event.type === 'navigation') {
    const eventGeneration = generation;
    const speaker = event.payload && speakers.get(event.payload.speakerId);
    let messageSequence = null;
    if (running && ['personal', 'audience'].includes(settings.mode) &&
        event.payload && event.payload.domain === 'BIBLE-VERSE' && speaker && speaker.listening) {
      navigationMessageSequence++;
      if (settings.showNavigationMessage) messageSequence = navigationMessageSequence;
      if (cancelNavigationMessage) cancelNavigationMessage();
    }
    navigationQueue = navigationQueue.then(() => navigate(event.payload, eventGeneration, messageSequence)).catch(showError);
  } else if (event.type === 'error') {
    enabled = false;
    running = false;
    clearSpeakers(false);
    status();
    showError(new Error(event.payload.message));
  } else if (event.type === 'paused') {
    running = false;
    clearSpeakers(false);
    status();
  } else if (event.type === 'diagnostic') {
    console.warn('BibleSync:', event.payload.message);
  }
}

async function validateReference(reference, translation) {
  const match = /^([1-3]?[A-Za-z]+)[. ](\d+)(?:[.:](\d+))?$/.exec(reference);
  if (!match) throw new Error(i18n.t('bible-sync.invalid-reference', { reference }));
  const book = match[1];
  const chapter = Number(match[2]);
  const verse = match[3] ? Number(match[3]) : null;
  if (!await ipcNsi.moduleHasBook(translation, book) ||
      chapter < 1 || chapter > await ipcNsi.getBookChapterCount(translation, book) ||
      (verse !== null && (verse < 1 || verse > await ipcNsi.getChapterVerseCount(translation, book, chapter)))) {
    throw new Error(i18n.t('bible-sync.invalid-reference', { reference }));
  }
  return { book, chapter, verse };
}

async function parseReferences(reference, translation) {
  if (typeof reference !== 'string' || !reference.trim()) throw new Error(i18n.t('bible-sync.empty-reference'));
  const parts = reference.trim().split(/[;,]\s*|\s+(?=[1-3]?[A-Za-z]+[. ])/);
  const references = [];
  let multi = parts.length > 1;
  let previous = null;
  const append = (book, chapter, verse) => {
    if (references.length >= MAX_LIST_VERSES) {
      throw new Error(i18n.t('bible-sync.list-too-long', { count: MAX_LIST_VERSES }));
    }
    references.push(`${book}.${chapter}.${verse}`);
  };
  const addRange = async (first, last) => {
    const books = await ipcNsi.getBookList(translation);
    const firstBook = books.indexOf(first.book);
    const lastBook = books.indexOf(last.book);
    if (firstBook < 0 || lastBook < firstBook ||
        (firstBook === lastBook && (first.chapter > last.chapter ||
          (first.chapter === last.chapter && first.verse && last.verse && first.verse > last.verse)))) {
      throw new Error(i18n.t('bible-sync.invalid-reference', { reference }));
    }
    for (let b = firstBook; b <= lastBook; b++) {
      const book = books[b];
      const endChapter = b === lastBook ? last.chapter : await ipcNsi.getBookChapterCount(translation, book);
      for (let chapter = b === firstBook ? first.chapter : 1; chapter <= endChapter; chapter++) {
        const endVerse = b === lastBook && chapter === last.chapter && last.verse !== null ?
          last.verse : await ipcNsi.getChapterVerseCount(translation, book, chapter);
        const startVerse = b === firstBook && chapter === first.chapter ? (first.verse || 1) : 1;
        for (let verse = startVerse; verse <= endVerse; verse++) append(book, chapter, verse);
      }
    }
  };
  for (const part of parts) {
    if (!part) throw new Error(i18n.t('bible-sync.invalid-reference', { reference }));
    const range = part.split('-');
    if (range.length > 2) throw new Error(i18n.t('bible-sync.invalid-reference', { reference: part }));
    if (range.length === 1) {
      const full = /^\d+$/.test(part) && previous ? `${previous.book}.${previous.chapter}.${part}` : part;
      const parsed = await validateReference(full, translation);
      previous = parsed;
      if (parsed.verse === null && multi) {
        await addRange(parsed, parsed);
      } else {
        references.push(`${parsed.book}.${parsed.chapter}${parsed.verse === null ? '' : '.' + parsed.verse}`);
      }
      continue;
    }
    multi = true;
    const start = /^\d+$/.test(range[0]) && previous ? `${previous.book}.${previous.chapter}.${range[0]}` : range[0];
    const first = await validateReference(start, translation);
    const end = /^\d+$/.test(range[1]) ? `${first.book}.${first.chapter}.${range[1]}` : range[1];
    const last = await validateReference(end, translation);
    previous = last;
    await addRange(first, last);
  }
  return { references, multi };
}

async function navigate(payload, eventGeneration, messageSequence) {
  if (!isFeatureAvailable() || eventGeneration !== generation || !running || !['personal', 'audience'].includes(settings.mode) ||
      !payload || payload.domain !== 'BIBLE-VERSE' ||
      (messageSequence !== null && messageSequence !== navigationMessageSequence)) return;
  const speaker = speakers.get(payload.speakerId);
  if (!speaker || !speaker.listening) return;
  if (settings.showNavigationMessage) {
    const navigationDelay = getNavigationDelay() * 1000;
    const reference = await formatNavigationReference(payload.reference);
    if (eventGeneration !== generation || !running || !speakers.has(payload.speakerId) ||
        !speakers.get(payload.speakerId).listening ||
        (messageSequence !== null && messageSequence !== navigationMessageSequence)) return;
    const message = i18n.t('bible-sync.navigation-message', {
      speaker: speaker.user || speaker.application || speaker.device || speaker.address || i18n.t('bible-sync.title'),
      reference
    });
    const cancelButton = $('<button type="button">').text(i18n.t('general.cancel')).prop('outerHTML');
    const shouldNavigate = await new Promise((resolve) => {
      let completed = false;
      let toast;
      const cancel = (immediate) => {
        if (completed) return;
        completed = true;
        clearTimeout(timeout);
        cancelNavigationMessage = null;
        iziToast.hide({}, toast, 'button');
        if (immediate) toast.parentNode.style.display = 'none';
        resolve(false);
      };
      const timeout = setTimeout(() => {
        completed = true;
        cancelNavigationMessage = null;
        resolve(true);
      }, navigationDelay);
      try {
        iziToast.info({
          title: i18n.t('bible-sync.title'),
          message: $('<div>').text(message).html(),
          timeout: navigationDelay,
          position: platformHelper.getIziPosition(),
          class: 'bible-sync-navigation-toast',
          close: false,
          progressBar: true,
          progressBarColor: '#1565c0',
          pauseOnHover: false,
          onOpening: (options, element) => { toast = element; },
          buttons: [[cancelButton, () => cancel(false), !platformHelper.isCordova() && !platformHelper.isMobile()]]
        });
        cancelNavigationMessage = () => cancel(true);
      } catch (error) {
        clearTimeout(timeout);
        throw error;
      }
    });
    if (!shouldNavigate) return;
    if (eventGeneration !== generation || !running || !speakers.has(payload.speakerId) ||
        !speakers.get(payload.speakerId).listening) return;
  }
  const tabController = app_controller.tab_controller;
  tabController.cancelPendingTabNavigation();
  let tab = tabController.getTab();
  const originalTab = tab;
  const parseForTab = async (value) => {
    const match = typeof value === 'string' && /^([1-3]?[A-Za-z]+)[. ]\d+(?:[.:]\d+)?$/.exec(value.trim());
    let target = originalTab;
    if (match && (originalTab.getTextType() !== 'book' || originalTab.getBook() !== match[1])) {
      target = tabController.getAllTabs().find((candidate) =>
        candidate.getTextType() === 'book' && candidate.getBook() === match[1]
      ) || originalTab;
    }
    const targetTranslation = target.getBibleTranslationId();
    if (!targetTranslation) throw new Error(i18n.t('bible-sync.no-bible'));
    return { target, translation: targetTranslation, parsed: await parseReferences(value, targetTranslation) };
  };
  let reference = payload.reference;
  let result;
  try {
    result = await parseForTab(reference);
  } catch (error) {
    if (!payload.alternateReference) throw error;
    reference = payload.alternateReference;
    result = await parseForTab(reference);
    iziToast.info({
      title: i18n.t('bible-sync.title'),
      message: i18n.t('bible-sync.alternate-reference'),
      position: platformHelper.getIziPosition()
    });
  }
  const parsed = result.parsed;
  const translation = result.translation;
  if (eventGeneration !== generation || !speakers.has(payload.speakerId) ||
      !speakers.get(payload.speakerId).listening || tabController.getTab() !== originalTab) return;
  if (parsed.multi) {
    const newTab = await tabController.addTab(undefined, true, translation);
    if (!newTab) throw new Error(i18n.t('bible-sync.tab-unavailable'));
    if (eventGeneration !== generation || tabController.getTab() !== newTab ||
        !speakers.has(payload.speakerId) || !speakers.get(payload.speakerId).listening) return;
    await app_controller.openXrefVerses(null, reference, parsed.references);
    return;
  }
  const ref = await validateReference(parsed.references[0], translation);
  if (eventGeneration !== generation || tabController.getTab() !== originalTab ||
      !speakers.has(payload.speakerId) || !speakers.get(payload.speakerId).listening ||
      result.target.getBibleTranslationId() !== translation) return;
  if (result.target !== originalTab) {
    const targetIndex = tabController.getAllTabs().indexOf(result.target);
    if (targetIndex < 0 || result.target.getTextType() !== 'book' || result.target.getBook() !== ref.book) return;
    tabController.selectTab(targetIndex, false);
    if (tabController.getTab() !== result.target) return;
    tab = result.target;
    await tabController.waitForTabShow(tab);
    if (eventGeneration !== generation || tabController.getTab() !== tab ||
        !speakers.has(payload.speakerId) || !speakers.get(payload.speakerId).listening ||
        tab.getTextType() !== 'book' || tab.getBook() !== ref.book ||
        tab.getBibleTranslationId() !== translation) return;
  }
  if (result.target === originalTab && settings.newBookTab === 'new' &&
      (tab.getTextType() !== 'book' || tab.getBook() !== ref.book)) {
    tab = await tabController.addTab(undefined, true, translation);
    if (!tab) throw new Error(i18n.t('bible-sync.tab-unavailable'));
  }
  const title = await ipcDb.getBookTitleTranslation(ref.book);
  const longTitle = await ipcDb.getBookLongTitle(ref.book);
  const instant = await app_controller.translation_controller.isInstantLoadingBook(translation, tab.getSecondBibleTranslationId(), ref.book);
  if (eventGeneration !== generation || tabController.getTab() !== tab ||
      !speakers.has(payload.speakerId) || !speakers.get(payload.speakerId).listening ||
      tab.getBibleTranslationId() !== translation) return;
  await app_controller.text_controller.loadBook(ref.book, title, longTitle, instant, ref.chapter, true);
  if (eventGeneration !== generation || tabController.getTab() !== tab ||
      !speakers.has(payload.speakerId) || !speakers.get(payload.speakerId).listening) return;
  if (ref.verse !== null && ref.verse !== 1) {
    const helper = new VerseReferenceHelper(ipcNsi);
    const absolute = await helper.referenceToAbsoluteVerseNr(translation, ref.book, ref.chapter, ref.verse);
    if (eventGeneration !== generation || tabController.getTab() !== tab ||
        !speakers.has(payload.speakerId) || !speakers.get(payload.speakerId).listening) return;
    const list = verseListController.getCurrentVerseList()[0];
    const element = list && list.querySelector('.verse-nr-' + absolute);
    if (!element) throw new Error(i18n.t('bible-sync.invalid-reference', { reference }));
    scrollElementInContainer(verseListController.getCurrentVerseListFrame()[0], element);
  } else {
    app_controller.navigation_pane.scrollToTop(undefined, instant ? ref.chapter : 1);
  }
}

module.exports.sendNavigation = async function(book, chapter, verse, translation) {
  if (!isFeatureAvailable() || !running || !['speaker', 'personal'].includes(settings.mode)) return;
  if (!book || !chapter || !translation) return;
  try {
    await window.ipcBibleSync.sendNavigation({
      bible: translation,
      reference: `${book}.${chapter}${verse ? '.' + verse : ''}`
    });
  } catch (error) {
    showError(error);
  }
};

module.exports.sendTabNavigation = async function(tab) {
  if (!isFeatureAvailable() || !running || !['speaker', 'personal'].includes(settings.mode) ||
      app_controller.tab_controller.getTab() !== tab || tab.getTextType() == null) return;

  let book = tab.getTextType() === 'book' ? tab.getBook() : null;
  const translation = tab.getBibleTranslationId();
  const anchor = verseListController.getFirstVisibleVerseAnchor() || tab.getLocation() || '';
  const verseMatch = /\s+([1-3]?[A-Za-z]+)\s+(\d+):(\d+)$/.exec(anchor);
  const chapterMatch = /\s+(\d+)(?:\s+section-header.*)?$/.exec(anchor);
  let chapter = book ? tab.getChapter() : null;
  let verse = null;
  if (verseMatch && (!book || verseMatch[1] === book)) {
    book = verseMatch[1];
    chapter = Number(verseMatch[2]);
    verse = Number(verseMatch[3]);
  } else if (book && chapterMatch) {
    chapter = Number(chapterMatch[1]);
  } else if (!anchor || anchor === 'top' || !book) {
    const list = verseListController.getCurrentVerseList()[0];
    let verseElement = list && list.querySelector('.verse-box');
    if (list && anchor && anchor !== 'top' && !book) {
      const anchors = Array.from(list.querySelectorAll('a.nav'));
      const index = anchors.findIndex((element) => element.name === anchor);
      const nextVerse = index < 0 ? null : anchors.slice(index).find((element) => element.closest('.verse-box'));
      verseElement = nextVerse && nextVerse.closest('.verse-box');
    }
    if (verseElement) {
      const box = new VerseBox(verseElement);
      chapter = box.getChapter();
      if (!book) {
        const verseAnchor = verseElement.querySelector('a.nav');
        const reference = verseAnchor && /\s+([1-3]?[A-Za-z]+)\s+(\d+):(\d+)$/.exec(verseAnchor.name);
        if (reference) {
          book = reference[1];
          chapter = Number(reference[2]);
          verse = Number(reference[3]);
        }
      }
    }
  }
  await module.exports.sendNavigation(book, chapter, verse, translation);
};

module.exports.init = async function() {
  if (!platformHelper.isSupportedPlatform()) {
    console.info('BibleSync is unavailable without a native backend.');
    return;
  }

  settings = { ...defaults, ...await ipcSettings.get(SETTINGS_KEY, defaults) };
  if (settings.mode === 'off') settings.mode = defaults.mode;
  enabled = false;
  running = false;
  window.ipcBibleSync.onEvent(onEvent);
  let featureAvailable = isFeatureAvailable();
  const featureObserver = new MutationObserver(() => {
    const available = isFeatureAvailable();
    if (available === featureAvailable) return;
    featureAvailable = available;
    if (!available) {
      featureGeneration++;
      enabled = false;
      running = false;
      clearSpeakers(true);
      if (configOpen) $('#bible-sync-box').dialog('close');
      status();
      window.ipcBibleSync.stop().catch(showError);
    }
  });
  featureObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  let startupStopError;
  try {
    await window.ipcBibleSync.stop();
  } catch (error) {
    startupStopError = error;
  }
  if (platformHelper.isCordova()) {
    nodejs.channel.on('engine', (message) => {
      if (message === 'resumed' && enabled && isFeatureAvailable()) start().catch((error) => {
        enabled = false;
        status();
        showError(error);
      });
      if (message === 'resume-error' && enabled) {
        enabled = false;
        running = false;
        status();
        showError(new Error(i18n.t('bible-sync.resume-error')));
      }
    });
  }
  eventController.subscribe('on-locale-changed', () => status());
  status();
  if (startupStopError) showError(startupStopError);
};

module.exports.isEnabled = function() {
  return enabled;
};

module.exports.setEnabled = async function(enable) {
  if (enable && !isFeatureAvailable()) return;
  if (saving || enabled === enable) return;
  if (enable && !settings.user) {
    showError(new Error(i18n.t('bible-sync.invalid-settings')));
    status();
    return;
  }
  saving = true;
  const operationGeneration = featureGeneration;
  $('#bible-sync-toggle').prop('disabled', true);
  const configControls = $('#bible-sync-mode, #bible-sync-user, #bible-sync-passphrase, #bible-sync-new-book-tab, #bible-sync-show-navigation-message, #bible-sync-navigation-delay')
    .prop('disabled', true);
  try {
    if (enable) {
      enabled = true;
      clearSpeakers(true);
      await start();
    } else {
      const wasRunning = running;
      enabled = false;
      running = false;
      status();
      try {
        await window.ipcBibleSync.stop();
        clearSpeakers(true);
      } catch (error) {
        if (operationGeneration === featureGeneration && isFeatureAvailable()) {
          enabled = true;
          running = wasRunning;
        }
        throw error;
      }
    }
    status();
  } catch (error) {
    if (enable) {
      enabled = false;
      running = false;
    }
    status();
    showError(error);
  } finally {
    saving = false;
    $('#bible-sync-toggle').prop('disabled', false);
    configControls.prop('disabled', false);
  }
};

module.exports.showDialog = async function() {
  if (!isFeatureAvailable()) return;
  $('#bible-sync-mode').val(settings.mode);
  $('#bible-sync-user').val(settings.user);
  $('#bible-sync-passphrase').val(settings.passphrase);
  $('#bible-sync-new-book-tab').val(settings.newBookTab);
  $('#bible-sync-show-navigation-message').prop('checked', settings.showNavigationMessage);
  $('#bible-sync-navigation-delay').val(getNavigationDelay());
  refreshSpeakers();
  status();
  let saveQueue = Promise.resolve();
  const save = (enable) => {
    saveQueue = saveQueue.then(() => saveSettings(enable)).catch(showError);
    return saveQueue;
  };
  const saveSettings = async (enable) => {
    if (saving || !isFeatureAvailable()) return;
    const next = {
      mode: $('#bible-sync-mode').val(),
      user: $('#bible-sync-user').val().trim(),
      passphrase: $('#bible-sync-passphrase').val().trim(),
      newBookTab: $('#bible-sync-new-book-tab').val(),
      showNavigationMessage: $('#bible-sync-show-navigation-message').prop('checked'),
      navigationDelay: Number($('#bible-sync-navigation-delay').val())
    };
    const hasControlCharacters = Array.from(next.user + next.passphrase).some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    });
    if (!['speaker', 'audience', 'personal'].includes(next.mode) ||
        !Number.isInteger(next.navigationDelay) || next.navigationDelay < 1 || next.navigationDelay > 60 ||
        hasControlCharacters || (enable && !next.user)) {
      showError(new Error(i18n.t('bible-sync.invalid-settings')));
      return;
    }
    const previous = settings;
    const wasEnabled = enabled;
    const operationGeneration = featureGeneration;
    const sessionChanged = next.mode !== previous.mode || next.user !== previous.user ||
      next.passphrase !== previous.passphrase;
    const restart = enable && (!wasEnabled || sessionChanged);
    settings = next;
    saving = true;
    try {
      if (restart) {
        enabled = true;
        clearSpeakers(true);
        await start();
      }
      await ipcSettings.set(SETTINGS_KEY, settings);
    } catch (error) {
      settings = previous;
      if (restart) {
        enabled = wasEnabled && operationGeneration === featureGeneration && isFeatureAvailable();
        try {
          if (enabled) {
            await start();
          } else {
            await window.ipcBibleSync.stop();
            running = false;
            clearSpeakers(true);
            status();
          }
        } catch (restoreError) {
          enabled = false;
          running = false;
          status();
          showError(restoreError);
        }
      }
      showError(error);
    } finally {
      saving = false;
    }
  };
  $('#bible-sync-mode, #bible-sync-user, #bible-sync-passphrase, #bible-sync-new-book-tab, #bible-sync-show-navigation-message, #bible-sync-navigation-delay')
    .off('change')
    .on('change', () => save(enabled));
  let toggling = false;
  $('#bible-sync-toggle').off('click').on('click', async () => {
    if (toggling) return;
    toggling = true;
    $('#bible-sync-toggle').prop('disabled', true);
    try {
      await saveQueue;
      await module.exports.setEnabled(!enabled);
    } finally {
      toggling = false;
      $('#bible-sync-toggle').prop('disabled', saving);
    }
  });
  const dialogOptions = uiHelper.getDialogOptions(Math.min(550, window.innerWidth - 30), null, true);
  dialogOptions.title = i18n.t('bible-sync.title');
  dialogOptions.modal = true;
  dialogOptions.resizable = dialogOptions.draggable;
  dialogOptions.dialogClass = 'ezra-dialog bible-sync-config-dialog';
  dialogOptions.open = () => {
    configOpen = true;
  };
  dialogOptions.close = () => {
    configOpen = false;
    setTimeout(promptNext, 0);
  };
  if (!platformHelper.isMobile() && !platformHelper.isCordova()) dialogOptions.dialogClass += ' bible-sync-config-dialog-desktop';
  dialogOptions.maxHeight = window.innerHeight - 30;
  $('#bible-sync-box').dialog(dialogOptions);
  showSpeakersIfHidden();
  uiHelper.fixDialogCloseIconOnCordova('bible-sync-config-dialog');
};
