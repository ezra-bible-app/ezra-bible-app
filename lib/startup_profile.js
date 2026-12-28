/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

(function () {
  var enabled;
  try {
    enabled = window.localStorage.getItem('ezra.startupProfiling') === '1';
  } catch (error) {
    console.warn('Could not read startup profiling setting:', error);
    return;
  }
  if (!enabled) return;

  var performance = window.performance;
  if (!performance || typeof performance.now !== 'function') {
    console.warn('Startup profiling requires performance.now().');
    return;
  }

  var milestones = Object.create(null);
  function mark(name) {
    if (Object.prototype.hasOwnProperty.call(milestones, name)) return;
    var time = performance.now();
    milestones[name] = time;
    if (typeof performance.mark === 'function') performance.mark('startup:' + name);
    console.log('STARTUP_PROFILE ' + JSON.stringify({ name: name, ms: time }));
  }

  window.startupProfile = {
    mark: mark,
    reportPaint: function () {
      var entries = typeof performance.getEntriesByName === 'function'
        ? performance.getEntriesByName('first-contentful-paint', 'paint') : [];
      console.log('STARTUP_PROFILE ' + JSON.stringify({
        name: 'first-contentful-paint',
        ms: entries.length ? entries[0].startTime : null
      }));
    }
  };

  mark('web-entry');
  document.addEventListener('DOMContentLoaded', function () { mark('dom-ready'); }, { once: true });
  document.addEventListener('deviceready', function () { mark('device-ready'); }, { once: true });
}());
