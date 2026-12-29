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
 * Libraries that are not part of the Cordova startup bundle. There they are loaded from
 * separate scripts on first use, while Electron can simply require them.
 */
const libraries = {
  codemirror: {
    globalName: 'ezraCodeMirror',
    script: 'dist/codemirror.js',
    requireLibrary: () => require('../lazy/codemirror.js')
  },
  strongs: {
    globalName: 'ezraStrongs',
    script: 'dist/strongs.js',
    requireLibrary: () => require('../lazy/strongs.js')
  },
  chart: {
    globalName: 'ezraChart',
    script: 'dist/chart.js',
    requireLibrary: () => require('../lazy/chart.js')
  },
  fuse: {
    globalName: 'ezraFuse',
    script: 'dist/fuse.js',
    requireLibrary: () => require('../lazy/fuse.js')
  },
  dropbox: {
    globalName: 'ezraDropbox',
    script: 'dist/dropbox.js',
    requireLibrary: () => require('../lazy/dropbox.js')
  }
};

const pendingScripts = {};

function injectScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error(`Could not load script ${src}`));
    };
    document.head.appendChild(script);
  });
}

/** Returns the library if it is available synchronously, otherwise null. */
function get(name) {
  const { globalName, requireLibrary } = libraries[name];
  if (window[globalName]) return window[globalName];

  try {
    return requireLibrary();
  } catch (e) {
    if (e.code !== 'MODULE_NOT_FOUND') throw e;
    return null;
  }
}

async function load(name) {
  const library = get(name);
  if (library) return library;

  const { globalName, script } = libraries[name];
  if (!pendingScripts[name]) {
    pendingScripts[name] = injectScript(script).catch((e) => {
      delete pendingScripts[name];
      throw e;
    });
  }

  await pendingScripts[name];
  return window[globalName];
}

module.exports = { get, load };
