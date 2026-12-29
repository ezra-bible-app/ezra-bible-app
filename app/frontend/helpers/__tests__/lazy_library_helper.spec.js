/**
 * @jest-environment jsdom
 */

// Simulates the Cordova bundle, where the library is excluded and cannot be required
jest.mock('../../lazy/strongs.js', () => {
  throw Object.assign(new Error('Cannot find module'), { code: 'MODULE_NOT_FOUND' });
});

const lazyLibraryHelper = require('../lazy_library_helper.js');

describe('lazy libraries', () => {
  afterEach(() => {
    delete window.ezraStrongs;
    document.head.innerHTML = '';
  });

  it('loads the script only once for concurrent requests', async () => {
    const first = lazyLibraryHelper.load('strongs');
    const second = lazyLibraryHelper.load('strongs');
    const scripts = document.head.querySelectorAll('script');
    expect(scripts).toHaveLength(1);
    expect(scripts[0].getAttribute('src')).toBe('dist/strongs.js');

    window.ezraStrongs = { H1: {} };
    scripts[0].onload();

    expect(await first).toBe(window.ezraStrongs);
    expect(await second).toBe(window.ezraStrongs);
  });
});
