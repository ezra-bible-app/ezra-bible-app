/**
 * @jest-environment jsdom
 */

jest.mock('../../controllers/verse_list_controller.js', () => ({
  getCurrentVerseListFrame: jest.fn(() => 'verse-list-frame')
}));
jest.mock('../../controllers/event_controller.js', () => ({ subscribe: jest.fn() }));
jest.mock('../../helpers/lazy_library_helper.js', () => ({ load: jest.fn() }));

const VerseStatisticsChart = require('../verse_statistics_chart.js');

describe('VerseStatisticsChart.getChartContainer', () => {
  let chart;

  beforeEach(() => {
    global.$ = jest.fn((selector) => selector);
    global.app_controller = {
      tab_controller: {
        getTab: () => ({
          getSearchResultsInTab: () => false,
          getSearchResultsDisplayMode: () => 'popup'
        })
      }
    };
    chart = new VerseStatisticsChart();
  });

  afterEach(() => {
    delete global.$;
    delete global.app_controller;
  });

  test('uses the popup for search results in popup mode', () => {
    expect(chart.getChartContainer(0, 'search_results')).toBe('#search-results-box');
    expect(chart.getChartContainer(0)).toBe('#search-results-box');
  });

  test.each(['tagged_verses', 'xrefs'])('uses the verse list frame for %s', (textType) => {
    expect(chart.getChartContainer(0, textType)).toBe('verse-list-frame');
  });
});
