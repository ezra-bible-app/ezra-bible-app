/* This file is part of Ezra Bible App.
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('../../../controllers/event_controller.js', () => ({
  subscribe: jest.fn(),
  subscribePrioritized: jest.fn()
}));

const ToolPanelRegistry = require('../tool_panel_registry.js');
const NoteFilesPanel = require('../note_files_panel.js');

describe('note files panel startup availability', () => {
  let registry;
  let panel;

  afterEach(() => {
    if (registry && registry.featureObserver) registry.featureObserver.disconnect();
    if (panel) panel.featureObserver.disconnect();
    document.documentElement.classList.remove('feature-ezraNoteFiles');
    document.body.innerHTML = '';
    delete window.ipcSettings;
    delete window.app_controller;
    jest.restoreAllMocks();
  });

  test.each([undefined, false, true])(
    'ignores the legacy visibility setting (%s) and respects feature and registry settings',
    async legacyValue => {
      for (const featureEnabled of [false, true]) {
        for (const registryDisabled of [false, true]) {
          document.documentElement.classList.toggle('feature-ezraNoteFiles', featureEnabled);
          const settings = {
            get: jest.fn(async (key, fallback) => {
              if (key === 'disabledToolPanels') return registryDisabled ? ['notes-panel'] : [];
              if (key === 'enableNoteFilesPanel') return legacyValue === undefined ? fallback : legacyValue;
              return fallback;
            })
          };
          window.ipcSettings = settings;
          window.app_controller = {
            tab_controller: { getCurrentTabNoteFileId: jest.fn(async () => 1) }
          };
          registry = new ToolPanelRegistry(settings);
          registry.register(NoteFilesPanel.panelDefinition);
          await registry.loadConfiguration();
          const buttons = document.createElement('div');
          const container = document.createElement('div');
          document.body.append(buttons, container);
          registry.render(buttons, container);
          await registry.initializePanel('notes-panel', window.app_controller);
          panel = registry.getInstance('notes-panel');
          jest.spyOn(panel, 'refreshNoteFiles').mockResolvedValue();
          await panel.init();

          const button = buttons.querySelector('#note-files-panel-button');
          expect(button.classList.contains('hidden')).toBe(false);
          expect(button.classList.contains('feature-disabled')).toBe(!featureEnabled);
          expect(button.classList.contains('registry-disabled')).toBe(registryDisabled);
          expect(registry.isEnabled('notes-panel')).toBe(featureEnabled && !registryDisabled);
          expect(settings.get).not.toHaveBeenCalledWith('enableNoteFilesPanel', expect.anything());

          registry.featureObserver.disconnect();
          panel.featureObserver.disconnect();
          document.body.innerHTML = '';
        }
      }
    }
  );
});
