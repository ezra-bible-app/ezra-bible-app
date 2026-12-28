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

const getToolPanel = id => require('../components/tool_panel/tool_panels.js').getInstance(id);

const { waitUntilIdle } = require('../helpers/ezra_helper.js');
const i18nHelper = require('../helpers/i18n_helper.js');
const Verse = require('./verse.js');

/**
 * DOM-backed adapter for a rendered verse box. Reads reference attributes and
 * text, builds Verse identities, and updates the box's tag data, tooltip, and
 * visible tag elements. It works with the existing rendered markup rather than
 * maintaining an independent copy of verse state.
 *
 * Several methods tolerate a null element, but methods that parse a reference
 * or manipulate tag markup also depend on specific descendants and globals.
 * Callers must supply the markup and initialized controllers those methods use.
 *
 * @category UI Model
 */
class VerseBox {
  /** @param {?HTMLElement} verseBoxElement - Rendered verse-box element */
  constructor(verseBoxElement) {
    this.verseBoxElement = verseBoxElement;
  }

  /**
   * Build a Verse from the rendered reference. If both translation IDs are
   * supplied, map the absolute verse number to the target versification;
   * otherwise use the number stored on the element. A book-note box instead
   * uses the current tab's book and null verse coordinates.
   *
   * @param {string} [referenceSeparator=window.reference_separator]
   * @param {string} [sourceBibleTranslationId]
   * @param {string} [targetBibleTranslationId]
   * @returns {Promise<Verse>}
   */
  async getVerseObject(referenceSeparator=window.reference_separator,
                       sourceBibleTranslationId=undefined,
                       targetBibleTranslationId=undefined) {

    var isBookNoteVerse = this.isBookNoteVerse();
    var verse = undefined;

    if (isBookNoteVerse) {
      verse = new Verse(
        app_controller.tab_controller.getTab().getBook(),
        null,
        null,
        null,
        isBookNoteVerse
      );

    } else {
      let absoluteVerseNumber = null;

      if (sourceBibleTranslationId != null && targetBibleTranslationId != null) {
        absoluteVerseNumber = await this.getMappedAbsoluteVerseNumber(sourceBibleTranslationId, targetBibleTranslationId);
      } else {
        absoluteVerseNumber = this.getAbsoluteVerseNumber();
      }

      verse = new Verse(
        this.getBibleBookShortTitle(),
        absoluteVerseNumber,
        this.getChapter(referenceSeparator),
        this.getVerseNumber(referenceSeparator),
        isBookNoteVerse
      );
    }

    return verse;
  }

  /** @returns {boolean} Whether the element has the `book-notes` class */
  isBookNoteVerse() {
    if (this.verseBoxElement == null) {
      return false;
    } else {
      return this.verseBoxElement.classList.contains('book-notes');
    }
  }

  /** @returns {?string} Rendered verse-reference ID, or null */
  getVerseReferenceId() {
    if (this.verseBoxElement == null) {
      return null;
    } else {
      return this.verseBoxElement.getAttribute('verse-reference-id');
    }
  }

  /**
   * @returns {?number} Parsed `abs-verse-nr`, null for no element, or NaN
   * when the attribute cannot be parsed
   */
  getAbsoluteVerseNumber() {
    if (this.verseBoxElement == null) {
      return null;
    } else {
      return parseInt(this.verseBoxElement.getAttribute('abs-verse-nr'));
    }
  }

  /** @returns {?string} Rendered Bible book short title, or null */
  getBibleBookShortTitle() {
    if (this.verseBoxElement == null) {
      return null;
    } else {
      return this.verseBoxElement.getAttribute('verse-bible-book-short');
    }
  }

  /** @returns {?string} Visible reference text, or null if unavailable */
  getReference() {
    if (this.verseBoxElement == null) {
      return null;
    } else {
      var verseReferenceElement = this.verseBoxElement.querySelector('.verse-reference-content');
      var verseReference = null;
      
      if (verseReferenceElement != null) {
        verseReference = verseReferenceElement.innerText;
      }

      return verseReference;
    }
  }

  /**
   * Split the displayed reference. A non-null element must contain
   * `.verse-reference-content`; missing reference text causes an error.
   * @param {string} [referenceSeparator=window.reference_separator]
   * @returns {?string[]} Reference parts, or null if there is no element
   */
  getSplittedReference(referenceSeparator=window.reference_separator) {
    if (this.verseBoxElement == null) {
      return null;
    } else {
      var verseReference = this.getReference();
      var splittedReference = verseReference.split(referenceSeparator);
      return splittedReference;
    }
  }

  /**
   * @param {string} [referenceSeparator=window.reference_separator]
   * @returns {?number} Parsed chapter, null for no element, or NaN if invalid
   */
  getChapter(referenceSeparator=window.reference_separator) {
    var splittedReference = this.getSplittedReference(referenceSeparator);

    if (splittedReference != null) {
      var chapter = parseInt(splittedReference[0]);
      return chapter;
    } else {
      return null;
    }
  }

  /**
   * @param {string} [referenceSeparator=window.reference_separator]
   * @returns {?number} Parsed verse number, null for no element, or NaN if invalid
   */
  getVerseNumber(referenceSeparator=window.reference_separator) {
    var splittedReference = this.getSplittedReference(referenceSeparator);

    if (splittedReference != null) {
      var verseNumber = parseInt(splittedReference[1]);
      return verseNumber;
    } else {
      return null;
    }
  }

  /**
   * Look up the source and target versifications and resolve this reference
   * through the database. Hebrew targets use the Hebrew absolute number;
   * other targets use the English absolute number.
   *
   * @param {string} sourceBibleTranslationId
   * @param {string} targetBibleTranslationId
   * @returns {Promise<?number>} Mapped absolute verse number
   */
  async getMappedAbsoluteVerseNumber(sourceBibleTranslationId, targetBibleTranslationId) {
    const swordModuleHelper = require('../helpers/sword_module_helper.js');
    const sourceVersification = await swordModuleHelper.getVersification(sourceBibleTranslationId);
    const targetVersification = await swordModuleHelper.getVersification(targetBibleTranslationId);
    const referenceSeparator = await i18nHelper.getReferenceSeparator(sourceBibleTranslationId);

    const absoluteVerseNumbers = await ipcDb.getAbsoluteVerseNumbersFromReference(sourceVersification,
                                                                                 this.getBibleBookShortTitle(),
                                                                                 this.getAbsoluteVerseNumber(),
                                                                                 this.getChapter(referenceSeparator),
                                                                                 this.getVerseNumber(referenceSeparator));

    let mappedAbsoluteVerseNr = null;
    if (targetVersification == 'HEBREW') {
      mappedAbsoluteVerseNr = absoluteVerseNumbers.absoluteVerseNrHeb;
    } else {
      mappedAbsoluteVerseNr = absoluteVerseNumbers.absoluteVerseNrEng;
    }

    return mappedAbsoluteVerseNr;
  }

  /**
   * Collect and sort global and book tag titles from the tag-data markup.
   * Book tags receive an asterisk suffix.
   * @returns {?string} Comma-separated titles, or null if there is no element
   */
  getTagTitleFromTagData() {
    if (this.verseBoxElement == null) {
      return null;
    }

    var tag_elements = $(this.verseBoxElement).find('.tag-global, .tag-book');

    var tag_title_array = Array();

    for (var i = 0; i < tag_elements.length; i++) {
      var current_tag_element = $(tag_elements[i]);
      var current_title = current_tag_element.find('.tag-title').html();
      var current_tag_is_book = current_tag_element.hasClass('tag-book');
      if (current_tag_is_book) current_title = current_title + '*';

      tag_title_array.push(current_title);
    }

    tag_title_array.sort();

    return tag_title_array.join(', ');
  }

  /** Copy tag-data titles into the `.tag-info` tooltip. */
  updateTagTooltip() {
    if (this.verseBoxElement == null) {
      return null;
    }

    var new_tooltip = this.getTagTitleFromTagData();
    $(this.verseBoxElement).find('.tag-info').attr('title', new_tooltip);
  }


  /**
   * Read titles from the `.tag-info` tooltip, split on comma-space.
   * The tooltip is expected to exist; an empty title splits to `['']`.
   * @returns {?string[]} Titles, or null if there is no element
   */
  getTagTitleArray() {
    if (this.verseBoxElement == null) {
      return null;
    }

    return $(this.verseBoxElement).find('.tag-info').attr('title').split(', ');
  }

  /**
   * Rebuild visible tag elements from supplied titles or the current tooltip.
   * The active tag-group filter determines which tags receive the hidden class.
   * Titles not found in the tag store are omitted.
   *
   * @param {string[]} [tag_title_array]
   * @returns {Promise<void>}
   */
  async updateVisibleTags(tag_title_array=undefined) {
    if (this.verseBoxElement == null) {
      return;
    }

    let tagGroupFilterOption = app_controller.optionsMenu._tagGroupFilterOption;
    const tagPanel = getToolPanel('tag-panel');
    let tagGroupId = tagPanel.currentTagGroupId;
    let filterTags = true;
    let tagGroupMemberIds = [];

    if (tagGroupId == null || tagGroupId < 0 || !tagGroupFilterOption.isChecked) {
      filterTags = false;
    } else {
      tagGroupMemberIds = await tagPanel.tag_store.getTagGroupMemberIds(tagGroupId);
    }

    var tag_box = $(this.verseBoxElement).find('.tag-box');
    tag_box.empty();

    if (tag_title_array == undefined) {
      tag_title_array = this.getTagTitleArray();
    }

    for (let i = 0; i < tag_title_array.length; i++) {
      let current_tag_title = tag_title_array[i];
      let current_tag = await tagPanel.tag_store.getTagByTitle(current_tag_title);

      if (current_tag != null) {
        let visible = true;

        if (filterTags && !tagGroupMemberIds.includes(current_tag.id)) {
          visible = false;
        }

        let tag_html = this.htmlForVisibleTag(current_tag_title, current_tag.id, visible);
        tag_box.append(tag_html);
      }
    }

    if (tag_title_array.length > 0) {
      $(this.verseBoxElement).find('.tag').bind('click', async (event) => {
        const verseListController = require('../controllers/verse_list_controller.js');
        await verseListController.handleReferenceClick(event);
      });
    }
  }

  /**
   * Animate a rendered tag with the current theme's highlight color.
   * @param {number|string} tagId
   * @returns {Promise<void>}
   */
  async highlightTag(tagId) {
    let color = 'var(--highlight-object-color)';
    
    if (await theme_controller.isNightModeUsed()) {
      color = 'var(--highlight-object-color-dark)';
    }

    $(this.verseBoxElement).find(`.tag[tag-id='${tagId}']`).effect("highlight", {color: color}, 3000);
  }

  /**
   * Build the markup used for a visible or hidden tag.
   * @param {string} tag_title
   * @param {number|string} [newTagId]
   * @param {boolean} [visible=true]
   * @returns {string} Tag HTML
   */
  htmlForVisibleTag(tag_title, newTagId, visible=true) {
    let cssClass = visible ? 'tag' : 'tag hidden';
    let tagHtml = `<div class='${cssClass}' title='${i18n.t('bible-browser.tag-hint')}'`;

    if (newTagId !== undefined) {
      tagHtml += ` tag-id='${newTagId}'`;
    }

    tagHtml += `>${tag_title}</div>`;

    return tagHtml;
  }

  /**
   * Apply an `assign` or `remove` action to the tooltip and, when changed,
   * update tag data and start rebuilding visible tags. The rebuild is not
   * awaited; optional highlighting is awaited after an idle period.
   *
   * @param {number|string} tag_id
   * @param {string} tag_title
   * @param {string} action - `assign` or `remove`
   * @param {boolean} [highlight=false]
   * @returns {Promise<void>}
   */
  async changeVerseListTagInfo(tag_id, tag_title, action, highlight=false) {
    if (this.verseBoxElement == null) {
      return;
    }

    var current_tag_info = this.verseBoxElement.querySelector('.tag-info');
    var current_tag_info_title = current_tag_info.getAttribute('title');

    var new_tag_info_title_array = this.getNewTagInfoTitleArray(current_tag_info_title, tag_title, action);
    var updated = this.updateTagInfoTitle(current_tag_info, new_tag_info_title_array, current_tag_info_title);

    if (updated) {
      this.updateTagDataContainer(tag_id, tag_title, action);
      this.updateVisibleTags(new_tag_info_title_array);

      if (highlight) {
        await waitUntilIdle();
        await this.highlightTag(tag_id);
      }
    }
  }

  /**
   * Derive a tooltip title array after assigning or removing a tag, avoiding
   * duplicate assignments. New assignments are sorted.
   * @param {string} tag_info_title - Existing comma-separated tooltip
   * @param {string} tag_title
   * @param {string} action - `assign` or `remove`
   * @returns {string[]}
   */
  getNewTagInfoTitleArray(tag_info_title, tag_title, action) {
    var already_there = false;
    var current_tag_info_title_array = new Array;
    var original_tag_title = tag_title;

    // If the tag title itself contains a comma then we need to replace it with
    // something else while we generate the new tag info title array,
    // because we use the comma as separator there.
    while (tag_title.indexOf(',') != -1) {
      tag_title = tag_title.replace(',', '|');
    }

    tag_info_title = tag_info_title.replace(original_tag_title, tag_title);

    if (tag_info_title != "" && tag_info_title != undefined) {
      current_tag_info_title_array = tag_info_title.split(', ');
    }

    switch (action) {
      case "assign":
        for (let j = 0; j < current_tag_info_title_array.length; j++) {
          if (current_tag_info_title_array[j] == tag_title) {
            already_there = true;
            break;
          }
        }

        if (!already_there) {
          current_tag_info_title_array.push(original_tag_title);
          current_tag_info_title_array.sort();
        }
        break;

      case "remove":
        for (let j = 0; j < current_tag_info_title_array.length; j++) {
          if (current_tag_info_title_array[j] == tag_title) {
            current_tag_info_title_array.splice(j, 1);
            break;
          }
        }
        
        break;
    }

    return current_tag_info_title_array;
  }

  /**
   * Update the tooltip and its visibility class only when its title changes.
   * @param {HTMLElement} tag_info
   * @param {string[]} new_title_array
   * @param {string} old_title
   * @returns {boolean} Whether the title changed
   */
  updateTagInfoTitle(tag_info, new_title_array, old_title) {
    var new_tag_info_title = "";

    if (new_title_array.length > 1) {
      new_tag_info_title = new_title_array.join(', ');
    } else {
      if (new_title_array.length == 1) {
        new_tag_info_title = new_title_array[0];
      } else {
        new_tag_info_title = "";
      }
    }

    if (new_tag_info_title == old_title) {
      return false;

    } else {
      tag_info.setAttribute('title', new_tag_info_title);
      if (new_tag_info_title != "") {
        tag_info.classList.add('visible');
      } else {
        tag_info.classList.remove('visible');
      }

      return true;
    }
  }

  /**
   * Add a global tag-data element or remove matching tag-data elements.
   * @param {number|string} tag_id
   * @param {string} tag_title
   * @param {string} action - `assign` or `remove`
   */
  updateTagDataContainer(tag_id, tag_title, action) {
    if (this.verseBoxElement == null) {
      return;
    }

    var current_tag_data_container = $(this.verseBoxElement.querySelector('.tag-data'));

    switch (action) {
      case "assign":
        var new_tag_data_div = this.newTagDataHtml("tag-global", tag_title, tag_id);
        current_tag_data_container.append(new_tag_data_div);
        break;

      case "remove":
        // eslint-disable-next-line no-unused-vars
        var existing_tag_data_div = current_tag_data_container.find('.tag-id').filter(function(index){
          return ($(this).html() == tag_id);
        }).parent();
        
        existing_tag_data_div.detach();
        break;
    }
  }

  /**
   * Build a tag-data element containing its title and ID.
   * @param {string} tag_class
   * @param {string} title
   * @param {number|string} id
   * @returns {string} Tag-data HTML
   */
  newTagDataHtml(tag_class, title, id) {
    var new_tag_data_div = "<div class='" + tag_class + "'>";
    new_tag_data_div += "<div class='tag-title'>" + title + "</div>";
    new_tag_data_div += "<div class='tag-id'>" + id + "</div>";
    new_tag_data_div += "</div>";

    return new_tag_data_div;
  }
}

module.exports = VerseBox;