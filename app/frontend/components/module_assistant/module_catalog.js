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

/**
 * Loads and filters repository and installed modules for the module assistant.
 * Adapts devotional requests to the SWORD dictionary type and caches repository results.
 */

const swordModuleHelper = require('../../helpers/sword_module_helper.js');

const cache = new Map();

/**
 * Clears cached repository module requests so the next lookup reloads module data.
 */
function clear() {
  cache.clear();
}

/**
 * Loads modules available to install from a repository, caching the in-flight/result
 * request by repository and native type. Maps devotional requests to SWORD dictionaries,
 * ensures custom repository metadata is current when needed, and filters results to the
 * requested assistant type.
 */
async function getRepositoryModules(repository, type) {
  const nativeType = type === 'DEVOTIONAL' ? 'DICT' : type;
  const key = `${repository}:${nativeType}`;

  if (!cache.has(key)) {
    const request = (async () => {
      if (nativeType === 'DICT') await ipcNsi.ensureCustomRepositoryModuleMetadataIsCurrent(repository);
      return ipcNsi.getAllRepoModules(repository, nativeType);
    })().then(modules => {
      if (!Array.isArray(modules)) throw new Error(`Could not load modules from ${repository}`);
      return modules;
    }).catch(error => {
      cache.delete(key);
      throw error;
    });

    cache.set(key, request);
  }

  const modules = await cache.get(key);
  return modules.filter(module => swordModuleHelper.isAvailableForInstallation(module, type));
}

/**
 * Loads locally installed modules for the requested assistant type. Devotional requests
 * use the SWORD dictionary type and the results are filtered to devotional modules.
 */
async function getInstalledModules(type) {
  const nativeType = type === 'DEVOTIONAL' ? 'DICT' : type;
  const modules = await ipcNsi.getAllLocalModules(nativeType);
  return modules.filter(module => swordModuleHelper.matchesAssistantType(module, type));
}

module.exports = { clear, getRepositoryModules, getInstalledModules };
