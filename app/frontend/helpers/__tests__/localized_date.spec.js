const i18nController = require('../../controllers/i18n_controller.js');
const i18nHelper = require('../i18n_helper.js');

describe('localized dates', () => {
  afterEach(() => jest.restoreAllMocks());

  it('normalizes SQLite timestamps before parsing them', () => {
    jest.spyOn(i18nController, 'getLocale').mockReturnValue('en-US');
    const parse = Date.parse;
    const parseSpy = jest.spyOn(Date, 'parse').mockImplementation(value => parse(value));

    const result = i18nHelper.getLocalizedDate('2026-12-30 13:29:53.806 +00:00');

    expect(parseSpy).toHaveBeenCalledWith('2026-12-30T13:29:53.806+00:00');
    expect(result).toBe(new Date('2026-12-30T13:29:53.806Z').toLocaleDateString('en-US'));
  });

  it('preserves ISO timestamps', () => {
    jest.spyOn(i18nController, 'getLocale').mockReturnValue('en-US');
    const parse = Date.parse;
    const parseSpy = jest.spyOn(Date, 'parse').mockImplementation(value => parse(value));

    i18nHelper.getLocalizedDate('2026-12-30T13:29:53.806Z');

    expect(parseSpy).toHaveBeenCalledWith('2026-12-30T13:29:53.806Z');
  });
});