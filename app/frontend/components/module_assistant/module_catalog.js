const { matchesAssistantType, isAvailableForInstallation } = require('../../../lib/devotional_modules.js');

const cache = new Map();

function clear() {
  cache.clear();
}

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
  return modules.filter(module => isAvailableForInstallation(module, type));
}

async function getInstalledModules(type) {
  const nativeType = type === 'DEVOTIONAL' ? 'DICT' : type;
  const modules = await ipcNsi.getAllLocalModules(nativeType);
  return modules.filter(module => matchesAssistantType(module, type));
}

module.exports = { clear, getRepositoryModules, getInstalledModules };
