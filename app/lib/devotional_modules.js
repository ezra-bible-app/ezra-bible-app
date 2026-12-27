function isDevotional(module) {
  return module.hasDailyDevotion === true || module.category === 'Daily Devotional';
}

function matchesAssistantType(module, type) {
  if (type === 'DEVOTIONAL') return isDevotional(module);

  if (type === 'DICT') return !isDevotional(module);

  return true;
}

function isAvailableForInstallation(module, type) {
  if (['GerHfa2002', 'GerHfaLex2002', 'Personal', 'NaveLinked'].includes(module.name)) return false;

  return matchesAssistantType(module, type) &&
    (type !== 'DICT' || !module.description.includes('Morph'));
}

module.exports = { isDevotional, matchesAssistantType, isAvailableForInstallation };
