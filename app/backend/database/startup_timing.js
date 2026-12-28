'use strict';

let nextId = 0;

function start(label) {
  if (!['1', 'true', 'yes'].includes(String(process.env.EZRA_DB_STARTUP_PROFILING || '').toLowerCase())) {
    return () => {};
  }

  const timer = `DB_STARTUP ${label} #${++nextId}`;
  console.time(timer);
  return () => console.timeEnd(timer);
}

module.exports = { start };
