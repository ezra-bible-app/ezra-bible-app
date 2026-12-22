/* This file is part of Ezra Bible App.

   Copyright (C) 2019 - 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version.

   Ezra Bible App is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with Ezra Bible App. See the file LICENSE.
   If not, see <http://www.gnu.org/licenses/>. */

/**
 * Registers the ordered tool-panel definitions and renders their buttons and
 * markup. Panel modules may provide an async initialize function.
 */
class ToolPanelRegistry {
  constructor(settings=null) {
    this.panels = [];
    this.rendered = false;
    this.initialized = false;
    this.initializing = false;
    this.initializedPanels = new Set();
    this.initializingPanels = new Set();
    this.settings = settings;
    this.disabledPanels = new Set();
    this.configurationLoaded = false;
    this.transition = Promise.resolve();
  }

  register(panel) {
    if (this.rendered) {
      throw new Error('Tool panels must be registered before rendering');
    }
    if (!panel || typeof panel.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(panel.id) ||
        typeof panel.event !== 'string' || !panel.event ||
        typeof panel.title !== 'string' || !panel.title ||
        typeof panel.icon !== 'string' || !panel.icon ||
        typeof panel.markup !== 'string' || !panel.markup ||
        (panel.buttonId !== undefined && (typeof panel.buttonId !== 'string' || !panel.buttonId)) ||
        (panel.defaultOpen !== undefined && typeof panel.defaultOpen !== 'boolean') ||
        (panel.hidden !== undefined && typeof panel.hidden !== 'boolean') ||
        (panel.initialize !== undefined && typeof panel.initialize !== 'function')) {
      throw new Error('Invalid tool panel definition');
    }
    if (this.panels.some(registered => registered.id === panel.id)) {
      throw new Error(`Tool panel "${panel.id}" is already registered`);
    }
    if (panel.buttonId && this.panels.some(registered => registered.buttonId === panel.buttonId)) {
      throw new Error(`Tool panel button "${panel.buttonId}" is already registered`);
    }
    if (panel.defaultOpen && this.panels.some(registered => registered.defaultOpen)) {
      throw new Error('Only one tool panel may be open by default');
    }
    this.panels.push(panel);
  }

  async loadConfiguration() {
    if (this.rendered || this.configurationLoaded) {
      throw new Error('Tool panel configuration must be loaded before rendering');
    }
    this.settings = this.settings || ipcSettings;
    const disabled = await this.settings.get('disabledToolPanels', []);
    if (!Array.isArray(disabled) || disabled.some(id => typeof id !== 'string')) {
      throw new Error('Invalid disabledToolPanels setting');
    }
    this.disabledPanels = new Set(disabled);
    this.configurationLoaded = true;
  }

  isEnabled(id) {
    if (!this.panels.some(panel => panel.id === id)) {
      throw new Error(`Unknown tool panel "${id}"`);
    }
    return !this.disabledPanels.has(id);
  }

  setEnabled(id, enabled) {
    if (typeof enabled !== 'boolean') {
      return Promise.reject(new Error('Tool panel enabled state must be a boolean'));
    }
    const operation = this.transition.then(() => this._setEnabled(id, enabled));
    this.transition = operation.catch(() => {});
    return operation;
  }

  async _setEnabled(id, enabled) {
    if (!this.configurationLoaded || !this.rendered) {
      throw new Error('Tool panel configuration is not ready');
    }
    if (this.isEnabled(id) === enabled) return;
    const previous = new Set(this.disabledPanels);
    const next = new Set(previous);
    if (enabled) next.delete(id);
    else next.add(id);
    await this.settings.set('disabledToolPanels', Array.from(next));
    this.disabledPanels = next;
    try {
      await this.buttons.setPanelEnabled(id, enabled);
    } catch (error) {
      this.disabledPanels = previous;
      try {
        await this.settings.set('disabledToolPanels', Array.from(previous));
        await this.buttons.setPanelEnabled(id, !enabled);
      } catch (rollbackError) {
        const combined = new Error('Tool panel change and rollback failed');
        combined.cause = error;
        combined.rollbackError = rollbackError;
        throw combined;
      }
      throw error;
    }
  }

  notifyDisabled(id) {
    const panel = this.panels.find(candidate => candidate.id === id);
    if (!panel) throw new Error(`Unknown tool panel "${id}"`);
    // eslint-disable-next-line no-undef
    iziToast.info({
      message: i18n.t('general.tool-panel-disabled', { panel: i18n.t(panel.title) }),
      position: platformHelper.getIziPosition(),
      timeout: 5000
    });
  }

  render(buttons, container) {
    if (this.rendered || !buttons || !container) {
      throw new Error('Tool panel registry cannot be rendered');
    }

    const buttonFragment = document.createDocumentFragment();
    const panelFragment = document.createDocumentFragment();

    this.panels.forEach(panel => {
      const template = document.createElement('template');
      template.innerHTML = panel.markup.trim();
      const elements = template.content.children;
      if (elements.length !== 1 || elements[0].id !== panel.id) {
        throw new Error(`Markup for tool panel "${panel.id}" must have one root with the panel ID`);
      }

      const button = document.createElement('button');
      button.setAttribute('event', panel.event);
      button.setAttribute('i18n', `[title]${panel.title}`);
      button.setAttribute('rel', panel.id);
      button.setAttribute('default', String(Boolean(panel.defaultOpen)));
      if (panel.buttonId) button.id = panel.buttonId;
      if (panel.hidden) button.classList.add('hidden');
      if (this.disabledPanels.has(panel.id)) button.classList.add('registry-disabled');
      const icon = document.createElement('i');
      icon.className = panel.icon;
      button.appendChild(icon);
      buttonFragment.appendChild(button);
      panelFragment.appendChild(template.content);
    });

    buttons.appendChild(buttonFragment);
    container.appendChild(panelFragment);
    this.buttons = buttons;
    this.rendered = true;
  }

  async initializePanel(id, appController) {
    if (!this.rendered || this.initializedPanels.has(id) || this.initializingPanels.has(id)) {
      throw new Error(`Tool panel "${id}" cannot be initialized`);
    }
    const panel = this.panels.find(candidate => candidate.id === id);
    if (!panel) {
      throw new Error(`Unknown tool panel "${id}"`);
    }
    this.initializingPanels.add(id);
    try {
      if (panel.initialize) {
        await panel.initialize(appController);
      }
      this.initializedPanels.add(id);
    } finally {
      this.initializingPanels.delete(id);
    }
  }

  async initialize(appController) {
    if (!this.rendered || this.initialized || this.initializing) {
      throw new Error('Tool panels must be rendered and initialized only once');
    }
    this.initializing = true;
    try {
      for (const panel of this.panels) {
        if (!this.initializedPanels.has(panel.id)) {
          await this.initializePanel(panel.id, appController);
        }
      }
      this.initialized = true;
    } finally {
      this.initializing = false;
    }
  }
}

module.exports = ToolPanelRegistry;
