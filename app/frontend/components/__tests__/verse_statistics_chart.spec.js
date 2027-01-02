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

describe('VerseStatisticsChart accessibility', () => {
  test('labels a multi-book chart only after its canvas is drawn', async () => {
    const canvas = document.createElement('canvas');
    document.body.appendChild(canvas);
    canvas.getContext = jest.fn(() => ({ getImageData: () => ({ data: [0, 0, 0, 0] }) }));
    const wrapper = { 0: canvas, parent: () => ({ show: jest.fn() }) };
    global.$ = jest.fn(value => value);
    global.i18n = { t: jest.fn(() => 'Verse statistics chart') };
    global.ipcNsi = { getBookList: jest.fn().mockResolvedValue(['John', 'Romans']) };
    global.ipcGeneral = { getSearchStatisticChartData: jest.fn().mockResolvedValue([['John', 'Romans'], [2, 1]]) };
    global.app_controller = {
      tab_controller: { getTab: () => ({ getBibleTranslationId: () => 'KJV' }) },
      optionsMenu: { _nightModeOption: { isChecked: false } }
    };
    let chartOptions;
    const Chart = jest.fn((element, config) => { chartOptions = config.options; });
    require('../../helpers/lazy_library_helper.js').load.mockResolvedValue(Chart);
    const chart = new VerseStatisticsChart();
    chart.getVerseStatisticsChart = jest.fn(() => wrapper);

    await chart.updateChart(0, { John: 2, Romans: 1 }, 'search_results');
    expect(canvas.hasAttribute('aria-label')).toBe(false);
    chartOptions.animation.onComplete();
    expect(canvas.hasAttribute('aria-label')).toBe(false);
    canvas.getContext = jest.fn(() => ({ getImageData: () => ({ data: [0, 0, 0, 255] }) }));
    chartOptions.animation.onComplete();
    expect(canvas.getAttribute('role')).toBe('img');
    expect(canvas.getAttribute('aria-label')).toBe('Verse statistics chart: 2');
    canvas.remove();
    canvas.removeAttribute('aria-label');
    chartOptions.animation.onComplete();
    expect(canvas.hasAttribute('aria-label')).toBe(false);
    await chart.updateChart(0, { John: 2 }, 'search_results');
    expect(Chart).toHaveBeenCalledTimes(1);
    delete global.$;
    delete global.i18n;
    delete global.ipcNsi;
    delete global.ipcGeneral;
    delete global.app_controller;
  });
});
