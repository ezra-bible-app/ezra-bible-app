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

const { html, getPlatform } = require('../../helpers/ezra_helper.js');
const eventController = require('../../controllers/event_controller.js');
const i18nController = require('../../controllers/i18n_controller.js');
const swordModuleHelper = require('../../helpers/sword_module_helper.js');
const swordUrlHelper = require('../../helpers/sword_url_helper.js');
const ReferenceBoxHelper = require('./reference_box_helper.js');

const template = html`
<section id="devotional-panel" class="accordion-panel ui-accordion ui-widget ui-helper-reset ui-accordion-icons" tabindex="0">
  <h3 class="ui-accordion-header ui-helper-reset ui-state-default ui-state-active ui-corner-top">
    <a href="#" i18n="devotional-panel.title"></a>
    <span id="devotional-date-label" aria-live="polite"></span>
    <div id="devotional-panel-fullscreen-button" class="panel-header-icon panel-fullscreen-button fg-button ui-corner-all ui-state-default" i18n="[title]menu.fullscreen">
      <i class="fas fa-expand"></i>
    </div>
  </h3>
  <div id="devotional-panel-wrapper">
    <div id="devotional-panel-main" class="panel-wrapper ui-widget-content">
      <div id="devotional-empty" class="hidden">
        <p i18n="devotional-panel.no-modules"></p>
        <button id="devotional-configure" type="button" class="fg-button ui-corner-all ui-state-default" i18n="devotional-panel.configure"></button>
      </div>
      <div id="devotional-controls" class="hidden">
        <div class="devotional-module-controls">
          <select id="devotional-module" i18n="[aria-label]devotional-panel.module"></select>
          <button id="devotional-info" type="button" class="fg-button module-info-button ui-corner-all ui-state-default" i18n="[title]menu.show-module-info;[aria-label]menu.show-module-info"><i class="fas fa-info"></i></button>
        </div>
        <div class="devotional-date-controls">
          <button id="devotional-previous" type="button" class="fg-button ui-corner-all ui-state-default" i18n="[title]devotional-panel.previous;[aria-label]devotional-panel.previous"><i class="fas fa-chevron-left"></i></button>
          <input id="devotional-date" type="date" i18n="[aria-label]devotional-panel.date">
          <button id="devotional-next" type="button" class="fg-button ui-corner-all ui-state-default" i18n="[title]devotional-panel.next;[aria-label]devotional-panel.next"><i class="fas fa-chevron-right"></i></button>
          <button id="devotional-today" type="button" class="fg-button ui-corner-all ui-state-default" i18n="devotional-panel.today"></button>
          <button id="devotional-copy" type="button" class="fg-button copy-devotional-button ui-corner-all ui-state-default" i18n="[title]devotional-panel.copy;[aria-label]devotional-panel.copy" disabled><i class="fas fa-copy copy-icon"></i></button>
        </div>
      </div>
      <div id="devotional-status" role="status"></div>
      <div id="devotional-content" class="scrollable sword-module devotional-content panel-content reference-box"></div>
    </div>
    <div id="devotional-reference-box" class="tool-panel-reference-box reference-box scrollable ui-corner-bottom ui-widget-content"></div>
  </div>
</section>
`;

const REFERENCE_SELECTOR = 'reference, scripref, .sword-scripref, ref';

function buildClipboardHtml(heading, contentElement) {
  const clone = contentElement.cloneNode(true);

  clone.querySelectorAll(REFERENCE_SELECTOR).forEach(refEl => {
    const anchor = document.createElement('a');
    const osisRef = refEl.getAttribute('osisref') || refEl.getAttribute('data-osisref') || refEl.getAttribute('href');

    if (osisRef) {
      const href = osisRef.startsWith('sword://') ? osisRef : `sword://${osisRef}`;
      anchor.setAttribute('href', href);
    }

    anchor.className = 'sword-scripref';
    anchor.append(...Array.from(refEl.childNodes));
    refEl.replaceWith(anchor);
  });

  // Normalize any non-anchor elements that carry sword:// links

  clone.querySelectorAll('[href^="sword://"]:not(a)').forEach(el => {
    const anchor = document.createElement('a');
    anchor.setAttribute('href', el.getAttribute('href'));
    anchor.append(...Array.from(el.childNodes));
    el.replaceWith(anchor);
  });

  const headingElement = document.createElement('b');
  headingElement.textContent = heading;
  return `${headingElement.outerHTML}<br/><br/>${clone.innerHTML}`;
}

function localDate(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
}

function dateValue(date) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getNavigableChapterReference(references) {
  if (!Array.isArray(references) || references.length === 0) return null;

  const parsedReferences = references.map(reference => /^([^.]+)\.(\d+)(?:\.(\d+))?$/.exec(reference));
  if (parsedReferences.some(reference => reference == null)) return null;

  const book = parsedReferences[0][1];
  if (parsedReferences.some(reference => reference[1] !== book)) return null;

  const chapters = [...new Set(parsedReferences.map(reference => Number(reference[2])))].sort((a, b) => a - b);
  const isSingleChapterLink = references.length === 1 && parsedReferences[0][3] == null;
  const isConsecutiveChapterRange = chapters.length > 1 &&
    chapters.every((chapter, index) => index === 0 || chapter === chapters[index - 1] + 1);

  return isSingleChapterLink || isConsecutiveChapterRange ? { book, chapter: chapters[0] } : null;
}

/**
 * The DevotionalPanel component displays daily devotional entries with module and date navigation.
 * It supports devotional reference links and copying the current reading to the clipboard.
 *
 * @category Component
 */
class DevotionalPanel {
  constructor() {
    this.panel = document.getElementById('devotional-panel');
    this.select = document.getElementById('devotional-module');
    this.dateInput = document.getElementById('devotional-date');
    this.content = document.getElementById('devotional-content');
    this.status = document.getElementById('devotional-status');
    this.copyButton = document.getElementById('devotional-copy');
    this.referenceBox = new ReferenceBoxHelper(this.panel, document.getElementById('devotional-reference-box'));
    this.date = localDate();
    this.followToday = true;
    this.sequence = 0;
    this.active = false;
    this.timer = null;

    this.panel.addEventListener('keydown', event => {
      if (!this.active || !this.select.value || event.defaultPrevented ||
          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;

      const target = event.target;
      if (target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;

      const selectMenu = $(this.select).data('selectmenu');
      if (selectMenu && selectMenu.isOpen) return;

      event.preventDefault();
      event.stopPropagation();
      this.changeDay(event.key === 'ArrowLeft' ? -1 : 1);
    }, true);

    document.getElementById('devotional-configure').addEventListener('click', () => app_controller.openModuleSettingsAssistant('DEVOTIONAL'));
    document.getElementById('devotional-info').addEventListener('click', () => app_controller.info_popup.showAppInfo(this.select.value));
    document.getElementById('devotional-previous').addEventListener('click', () => this.changeDay(-1));
    document.getElementById('devotional-next').addEventListener('click', () => this.changeDay(1));
    document.getElementById('devotional-today').addEventListener('click', () => this.setDate(localDate()));
    this.copyButton.addEventListener('click', () => this.copyReading());

    this.dateInput.addEventListener('change', () => {
      const parts = this.dateInput.value.split('-').map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) this.setDate(new Date(parts[0], parts[1] - 1, parts[2], 12));
    });

    eventController.subscribe('on-devotional-panel-switched', open => {
      this.active = open;
      if (open) this.run(() => this.refresh());
    });

    eventController.subscribeMultiple(['on-devotional-added', 'on-devotional-removed'], () => {
      if (this.active) this.run(() => this.refresh());
    });

    eventController.subscribe('on-locale-changed', () => {
      if (this.active) this.run(() => this.render());
    });

    document.addEventListener('visibilitychange', () => this.checkToday());
    window.addEventListener('focus', () => this.checkToday());
    this.scheduleDateCheck();
  }

  run(action) {
    Promise.resolve().then(action).catch(error => {
      console.error('Daily devotional panel failed:', error);
      this.content.textContent = '';
      this.copyButton.disabled = true;
      this.status.textContent = i18n.t('devotional-panel.error');
    });
  }

  scheduleDateCheck() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.checkToday(), Math.max(1000, next - now + 100));
  }

  checkToday() {
    if (this.followToday && dateValue(this.date) !== dateValue(localDate())) {
      this.date = localDate();
      if (this.active) this.run(() => this.render());
    }

    this.scheduleDateCheck();
  }

  setDate(date) {
    this.date = localDate(date);
    this.followToday = dateValue(this.date) === dateValue(localDate());
    this.copyButton.disabled = true;
    this.run(() => this.render());
  }

  changeDay(delta) {
    const date = localDate(this.date);
    date.setDate(date.getDate() + delta);
    this.setDate(date);
  }

  async refresh() {
    const sequence = ++this.sequence;
    this.copyButton.disabled = true;

    const modules = (await ipcNsi.getAllLocalModules('DICT')).filter(swordModuleHelper.isDevotional);
    modules.sort(swordModuleHelper.sortModules);

    const saved = await ipcSettings.get('selectedDevotional', null);
    if (sequence !== this.sequence) return;

    this.select.replaceChildren();

    modules.forEach(module => {
      const option = document.createElement('option');
      option.value = module.name;
      option.textContent = platformHelper.isMobile() ? module.name : module.description;
      this.select.append(option);
    });

    document.getElementById('devotional-empty').classList.toggle('hidden', modules.length > 0);
    document.getElementById('devotional-controls').classList.toggle('hidden', modules.length === 0);

    if (!modules.length) {
      this.content.textContent = '';
      this.status.textContent = '';
      const dateLabel = document.getElementById('devotional-date-label');
      dateLabel.textContent = '';
      dateLabel.title = '';
      this.referenceBox.hideReferenceBox();
      return;
    }

    this.select.value = modules.some(module => module.name === saved) ? saved : modules[0].name;

    $(this.select).selectmenu({
      width: platformHelper.isMobile() ? 110 : 200,
      change: () => {
        this.copyButton.disabled = true;
        this.run(async () => {
          await ipcSettings.set('selectedDevotional', this.select.value);
          await this.render();
        });
      },
      open: () => {
        const button = $('#devotional-module-button');
        const menu = $('#devotional-module-menu');
        menu.width(button.outerWidth());
        menu.parent().position({ of: button, my: 'left top', at: 'left bottom', collision: 'flip' });
      }
    });

    await this.render();
  }

  async render() {
    const sequence = ++this.sequence;
    this.copyButton.disabled = true;
    this.dateInput.value = dateValue(this.date);

    const dateLabel = document.getElementById('devotional-date-label');
    dateLabel.textContent = this.date.toLocaleDateString(i18nController.getLocale(), {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
    });
    dateLabel.title = dateLabel.textContent;

    if (!this.select.value) return;

    const selectButton = document.getElementById('devotional-module-button');

    if (selectButton) {
      selectButton.setAttribute('aria-label', `${i18n.t('devotional-panel.module')}: ${this.select.selectedOptions[0].textContent}`);
    }

    this.status.textContent = i18n.t('general.loading');
    this.content.textContent = '';
    this.referenceBox.hideReferenceBox();
    const key = dateValue(this.date).slice(5).replace('-', '.');
    const entry = await ipcNsi.getRawModuleEntry(this.select.value, key, true);
    if (sequence !== this.sequence) return;

    this.status.textContent = entry == null || entry === '' ? i18n.t('devotional-panel.no-reading') : '';
    if (!entry) return;

    const markup = swordModuleHelper.formatDictionaryMarkup(entry)
      .replace(/<title(?=[\s/>])/gi, '<devotional-title')
      .replace(/<\/title\s*>/gi, '</devotional-title>');
    this.content.innerHTML = markup;

    this.content.querySelectorAll('devotional-title').forEach(title => {
      const paragraph = document.createElement('p');
      const bold = document.createElement('strong');
      bold.append(...title.childNodes);
      paragraph.append(bold);
      title.replaceWith(paragraph);
    });

    this.content.scrollTop = 0;
    this.content.setAttribute('module', this.select.value);
    this.content.setAttribute('module-context', `${this.select.value} – ${key}`);

    this.content.querySelectorAll(REFERENCE_SELECTOR).forEach(reference => {
      reference.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();

        this.openReference(reference).catch(error => {
          console.error('Could not open devotional Bible reference:', error);
        });
      });
    });

    swordUrlHelper.initSwordUrlLinks(this.content, this.referenceBox);
    this.copyButton.disabled = !this.content.innerText.trim();
  }

  async openReference(reference) {
    const newTabOption = app_controller.optionsMenu._verseListNewTabOption;

    if (newTabOption.isChecked && !getPlatform().isFullScreen()) {
      const popup = app_controller.verse_list_popup;
      await popup.initCurrentCommentaryDictXrefs(reference, false);

      const chapterReference = getNavigableChapterReference(popup.currentXrefs);

      if (chapterReference) {
        await this.openChapterInNewTab(chapterReference.book, chapterReference.chapter);
        return;
      }
    }

    await this.referenceBox.handleReferenceClick({
      target: reference,
      preventDefault() {},
      stopPropagation() {}
    }, false, true);
  }

  async openChapterInNewTab(bookCode, chapter) {
    const tabController = app_controller.tab_controller;
    const bibleTranslationId = tabController.getTab().getBibleTranslationId();
    const bibleBook = await ipcDb.getBibleBookBySwordReference(bookCode);

    if (bibleBook == null) {
      throw new Error(`Could not find a Bible book for devotional reference ${bookCode}.`);
    }

    bookCode = bibleBook.shortTitle;
    tabController.saveTabScrollPosition();

    const newTab = await tabController.addTab(undefined, true, bibleTranslationId);

    if (!newTab) {
      throw new Error('Could not open a new tab for the devotional chapter reference.');
    }

    await tabController.waitForTabShow(newTab);

    const bookTitle = await ipcDb.getBookTitleTranslation(bookCode);
    const referenceBookTitle = await ipcDb.getBookLongTitle(bookCode);
    await app_controller.book_selection_menu.selectBibleBook(
      bookCode,
      bookTitle,
      referenceBookTitle,
      chapter,
      false
    );

    if (newTab.getTextType() !== 'book' || newTab.getBook() !== bookCode || newTab.getChapter() !== chapter) {
      throw new Error(`Could not navigate to ${bookCode} ${chapter} in the new tab.`);
    }
  }

  async copyReading() {
    if (this.copyButton.disabled) return;

    const heading = `${this.select.selectedOptions[0].textContent} - ${document.getElementById('devotional-date-label').textContent}`;
    const text = `${heading}\n\n${this.content.innerText}`;
    const htmlText = buildClipboardHtml(heading, this.content);

    try {
      if (platformHelper.isCordova()) {
        await new Promise((resolve, reject) => getPlatform().copyToClipboard(text, htmlText, resolve, reject));
      } else {
        await getPlatform().copyToClipboard(text, htmlText);
      }
      uiHelper.showSuccessMessage(i18n.t('devotional-panel.copy-success'));
    } catch (error) {
      console.error('Could not copy daily devotional:', error);
      // eslint-disable-next-line no-undef
      iziToast.error({ message: i18n.t('devotional-panel.copy-error'), position: platformHelper.getIziPosition() });
    }
  }
}

DevotionalPanel.panelDefinition = {
  id: 'devotional-panel',
  featureClass: 'feature-ezraDailyDevotional',
  event: 'on-devotional-panel-switched',
  title: 'devotional-panel.title',
  icon: 'fa fa-calendar-day',
  stylesheet: 'css/devotional_panel.css',
  markup: template.innerHTML,
  init() {
    return new DevotionalPanel();
  }
};

module.exports = DevotionalPanel;