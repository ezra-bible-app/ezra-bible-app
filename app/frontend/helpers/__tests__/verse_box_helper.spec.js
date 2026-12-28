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

jest.mock('../../ui_models/verse_box.js', () => ({}));
jest.mock('../../controllers/verse_list_controller.js', () => ({}));
jest.mock('../section_label_helper.js', () => ({}));

const VerseBoxHelper = require('../verse_box_helper.js');

describe('VerseBoxHelper.sanitizeHtmlCode', () => {
  const helper = new VerseBoxHelper();

  it('preserves verse markup, sword links and allowed colors', () => {
    const html = '<div><reference osisRef="John.1.1"><a href="sword://John.1.1"><span style="color: #ff0000">Word</span></a></reference><br /><sup>1</sup></div>';

    expect(helper.sanitizeHtmlCode(html)).toBe('<div><reference osisref="John.1.1"><a href="sword://John.1.1"><span style="color:#ff0000">Word</span></a></reference><br /><sup>1</sup></div>');
  });

  it('removes scripts, unsafe link schemes and disallowed styles', () => {
    const html = '<script>alert(1)</script><a href="javascript:alert(1)">link</a><span style="color: red; background: url(https://example.com/x)">text</span>';

    expect(helper.sanitizeHtmlCode(html)).toBe('<a>link</a><span>text</span>');
  });

  it('does not allow raw-text, SVG animation or meta elements', () => {
    const html = '<textarea>text</textarea><xmp>text</xmp><svg><animate /></svg><meta http-equiv="refresh" content="0;url=javascript:alert(1)">';
    const container = document.createElement('div');
    container.innerHTML = helper.sanitizeHtmlCode(html);

    expect(container.querySelector('textarea, xmp, svg, animate, meta')).toBeNull();
  });
});
