require('../../../../../lib/jquery/jquery.js');
require('../config_option.js');

describe('configuration option accessibility', () => {
  beforeEach(() => {
    window.i18n = { t: key => key === 'reports' ? 'Send error reports' : 'Berichte senden' };
    document.body.innerHTML = '<config-option label="reports" autoLoad="false"></config-option>';
  });

  afterEach(() => {
    document.body.innerHTML = '';
    delete window.i18n;
  });

  it('updates the checkbox accessible label when localized', () => {
    const option = document.querySelector('config-option');
    const checkbox = option.querySelector('input');
    expect(checkbox.getAttribute('aria-label')).toBe('Send error reports');

    option.setAttribute('label', 'reports-de');
    option.localize();
    expect(checkbox.getAttribute('aria-label')).toBe('Berichte senden');
  });
});