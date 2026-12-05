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

require('../assistant_checkbox');

describe('<assistant-checkbox>', () => {

  it('renders without errors', () => {
    document.body.innerHTML = '<assistant-checkbox></assistant-checkbox>';
    expect(document.body.innerHTML).toEqual('<assistant-checkbox></assistant-checkbox>');
  });

  it('has a shadow DOM', () =>{
    const el = document.createElement('assistant-checkbox');
    document.body.appendChild(el);
    expect(el.shadowRoot).toBeDefined();
  });

  it('renders correctly', () => {
    document.body.innerHTML = '<assistant-checkbox count="5" code="grc" checked><span slot="label-text">Test</span></assistant-checkbox>';
    const el = document.querySelector('assistant-checkbox');
    
    expect(el.querySelector('[slot="label-text"]').textContent).toEqual('Test');
    expect(el.shadowRoot.textContent).toContain('(5)');

    expect(el.shadowRoot.querySelector('input[type="checkbox"]').checked).toEqual(true);

    expect(el.code).toEqual("grc");
  });

  it('updates count attribute', () => {
    document.body.innerHTML = '<assistant-checkbox code="grc"></assistant-checkbox>';
    const el = document.querySelector('assistant-checkbox');
    
    el.count = 7;    

    expect(el.shadowRoot.querySelector('#count').textContent).toEqual(' (7)');
  });

});
