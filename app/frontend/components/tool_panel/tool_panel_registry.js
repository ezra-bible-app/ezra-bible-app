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
 * markup. Panel initializers return the instances owned by the registry.
 */
class ToolPanelRegistry {
  /**
   * Create a registry with an optional settings client. If omitted, the global
   * ipcSettings client is used when configuration is loaded.
   *
   * @param {Object|null} [settings=null] - Client providing async get and set methods
   */
  constructor(settings=null) {
    this.panels = [];
    this.rendered = false;
    this.stylesheetsPromise = null;
    this.initialized = false;
    this.initializing = false;
    this.instances = new Map();
    this.initializingPanels = new Set();
    this.settings = settings;
    this.disabledPanels = new Set();
    this.configurationLoaded = false;
    this.transition = Promise.resolve();
  }

  /**
   * Add a panel definition in display and initialization order.
   *
   * @param {Object} panel - Panel definition
   * @param {string} panel.id - Unique ID matching the markup root; starts with a lowercase letter and contains only lowercase letters, digits, or hyphens
   * @param {string} panel.event - Event published when the panel is switched
   * @param {string} panel.title - Localization key for the button tooltip
   * @param {string} panel.icon - Button icon classes
   * @param {string} panel.markup - HTML containing one root element with the panel ID
   * @param {string} [panel.stylesheet] - Stylesheet URL relative to the document
   * @param {string} [panel.stylesheetMedia=screen] - CSS media for the stylesheet
   * @param {string} [panel.buttonId] - Unique button element ID
   * @param {boolean} [panel.defaultOpen] - Whether the panel is selected by default
   * @param {boolean} [panel.hidden] - Whether the button is initially feature-hidden
   * @param {string} [panel.featureClass] - Root class required for availability
   * @param {Function} panel.init - Sync or async initializer returning an instance, called with the app controller
   * @throws {Error} If already rendered or stylesheet loading started, or the definition conflicts with another panel or is invalid
   */
  register(panel) {
    if (this.rendered || this.stylesheetsPromise) {
      throw new Error('Tool panels must be registered before rendering or loading stylesheets');
    }
    if (!panel || typeof panel.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(panel.id) ||
        typeof panel.event !== 'string' || !panel.event ||
        typeof panel.title !== 'string' || !panel.title ||
        typeof panel.icon !== 'string' || !panel.icon ||
        typeof panel.markup !== 'string' || !panel.markup ||
        (panel.stylesheet !== undefined && (typeof panel.stylesheet !== 'string' || !panel.stylesheet.trim())) ||
        (panel.stylesheetMedia !== undefined && (typeof panel.stylesheetMedia !== 'string' || !panel.stylesheetMedia.trim() || !panel.stylesheet)) ||
        (panel.buttonId !== undefined && (typeof panel.buttonId !== 'string' || !panel.buttonId)) ||
        (panel.defaultOpen !== undefined && typeof panel.defaultOpen !== 'boolean') ||
        (panel.hidden !== undefined && typeof panel.hidden !== 'boolean') ||
        (panel.featureClass !== undefined && (typeof panel.featureClass !== 'string' || !/^feature-[a-z][a-zA-Z0-9-]*$/.test(panel.featureClass))) ||
        typeof panel.init !== 'function') {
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

  /**
   * Load registered stylesheets before the supplied head anchor. Identical URLs
   * and media share a link. Failed loads are logged and do not reject startup.
   *
   * @param {HTMLElement} anchor - Head element following the panel stylesheets
   * @returns {Promise<void>} Resolves after all stylesheets have loaded or failed
   * @throws {Error} If the anchor is not a direct child of the document head
   */
  loadStylesheets(anchor) {
    if (this.stylesheetsPromise) return this.stylesheetsPromise;
    if (!anchor || anchor.parentNode !== document.head) {
      throw new Error('Tool panel stylesheet anchor must be in the document head');
    }

    const stylesheets = new Map();
    this.panels.forEach(panel => {
      if (!panel.stylesheet) return;
      const media = panel.stylesheetMedia || 'screen';
      const key = JSON.stringify([new URL(panel.stylesheet, document.baseURI).href, media]);
      if (!stylesheets.has(key)) {
        stylesheets.set(key, { path: panel.stylesheet, media, panels: [] });
      }
      stylesheets.get(key).panels.push(panel.id);
    });

    const fragment = document.createDocumentFragment();
    const pending = Array.from(stylesheets.values(), stylesheet => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.type = 'text/css';
      link.media = stylesheet.media;
      link.href = stylesheet.path;
      const loaded = new Promise(resolve => {
        link.addEventListener('load', resolve, { once: true });
        link.addEventListener('error', () => {
          console.error(`Could not load stylesheet "${stylesheet.path}" for tool panels: ${stylesheet.panels.join(', ')}`);
          resolve();
        }, { once: true });
      });
      fragment.appendChild(link);
      return loaded;
    });
    this.stylesheetsPromise = Promise.all(pending).then(() => {});
    anchor.parentNode.insertBefore(fragment, anchor);
    return this.stylesheetsPromise;
  }

  /**
   * Load persisted disabled panel IDs before rendering. Unknown IDs are kept so
   * their settings survive when a panel is temporarily unregistered.
   *
   * @returns {Promise<void>}
   * @throws {Error} If configuration was already loaded, rendering has begun, or the stored value is invalid
   */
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

  /**
   * Check persisted registry and feature availability, independently of
   * temporary contextual button disabling.
   *
   * @param {string} id - Registered panel ID
   * @returns {boolean} Whether the panel is enabled and its feature is available
   * @throws {Error} If the panel is not registered
   */
  isEnabled(id) {
    if (!this.panels.some(panel => panel.id === id)) {
      throw new Error(`Unknown tool panel "${id}"`);
    }
    const panel = this.panels.find(candidate => candidate.id === id);
    return !this.disabledPanels.has(id) && this.isFeatureAvailable(panel);
  }

  isFeatureAvailable(panel) {
    return !panel.featureClass || document.documentElement.classList.contains(panel.featureClass);
  }

  /**
   * Return the initialized instance, even if its panel is disabled.
   *
   * @param {string} id - Registered panel ID
   * @returns {Object} The instance returned by the panel initializer
   * @throws {Error} If the panel is unknown or has not completed initialization
   */
  getInstance(id) {
    if (!this.panels.some(panel => panel.id === id)) {
      throw new Error(`Unknown tool panel "${id}"`);
    }
    if (!this.instances.has(id)) {
      throw new Error(`Tool panel "${id}" has not been initialized`);
    }
    return this.instances.get(id);
  }

  /**
   * Serialize and persist a panel availability change, then update its button
   * and selection. Disabling a panel does not destroy its markup or controller.
   *
   * @param {string} id - Registered panel ID
   * @param {boolean} enabled - Desired registry availability
   * @returns {Promise<void>} Rejects for invalid input, an unready registry, or a failed change
   */
  setEnabled(id, enabled) {
    if (typeof enabled !== 'boolean') {
      return Promise.reject(new Error('Tool panel enabled state must be a boolean'));
    }
    const operation = this.transition.then(() => this._setEnabled(id, enabled));
    this.transition = operation.catch(() => {});
    return operation;
  }

  /**
   * Apply one queued availability change and attempt to restore the previous
   * setting and button state if updating the button fails.
   *
   * @private
   * @param {string} id - Registered panel ID
   * @param {boolean} enabled - Desired registry availability
   * @returns {Promise<void>} Rejects if the change or its rollback fails
   */
  async _setEnabled(id, enabled) {
    if (!this.configurationLoaded || !this.rendered) {
      throw new Error('Tool panel configuration is not ready');
    }
    if (!this.panels.some(panel => panel.id === id)) {
      throw new Error(`Unknown tool panel "${id}"`);
    }
    if ((!this.disabledPanels.has(id)) === enabled) return;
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

  /**
   * Show a localized notification that a registered panel is unavailable.
   *
   * @param {string} id - Registered panel ID
   * @throws {Error} If the panel is not registered
   */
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

  /**
   * Append buttons and panel markup in registration order. Configuration
   * should be loaded first so persisted disabled buttons start hidden.
   *
   * @param {HTMLElement} buttons - Container for generated panel buttons
   * @param {HTMLElement} container - Container for generated panel markup
   * @throws {Error} If already rendered, containers are missing, or panel markup has an invalid root
   */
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
      if (!this.isFeatureAvailable(panel)) button.classList.add('feature-disabled');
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
    this.featureObserver = new MutationObserver(() => {
      this.panels.forEach(panel => {
        if (panel.featureClass) {
          const button = this.buttons.querySelector(`button[rel="${panel.id}"]`);
          button.classList.toggle('feature-disabled', !this.isFeatureAvailable(panel));
        }
      });
      const operation = this.transition.then(async () => {
        await customElements.whenDefined('panel-buttons');
        for (const panel of this.panels) {
          if (panel.featureClass) {
            await this.buttons.setPanelFeatureEnabled(panel.id, this.isFeatureAvailable(panel));
          }
        }
      });
      this.transition = operation.catch(error => {
        console.error('Could not update tool panel feature availability:', error);
      });
    });
    this.featureObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }

  /**
   * Initialize one rendered panel, for panels that must start before the
   * remaining registry initialization. A failed initializer can be retried.
   *
   * @param {string} id - Registered panel ID
   * @param {Object} appController - Application controller passed to the initializer
   * @returns {Promise<void>} Rejects if the panel is unknown, unrendered, already initialized, or initializing
   */
  async initializePanel(id, appController) {
    if (!this.rendered || this.instances.has(id) || this.initializingPanels.has(id)) {
      throw new Error(`Tool panel "${id}" cannot be initialized`);
    }
    const panel = this.panels.find(candidate => candidate.id === id);
    if (!panel) {
      throw new Error(`Unknown tool panel "${id}"`);
    }
    this.initializingPanels.add(id);
    try {
      const instance = await panel.init(appController);
      if (instance === null || typeof instance !== 'object') {
        throw new Error(`Initializer for tool panel "${id}" must return an object`);
      }
      this.instances.set(id, instance);
    } finally {
      this.initializingPanels.delete(id);
    }
  }

  /**
   * Initialize remaining panels in registration order, skipping those already
   * initialized individually. After a failure, retrying resumes with unfinished
   * panels; successful registry initialization may only happen once.
   *
   * @param {Object} appController - Application controller passed to each initializer
   * @returns {Promise<void>} Rejects if unrendered, already initialized, initializing, or an initializer fails
   */
  async initialize(appController) {
    if (!this.rendered || this.initialized || this.initializing) {
      throw new Error('Tool panels must be rendered and initialized only once');
    }
    this.initializing = true;
    try {
      for (const panel of this.panels) {
        if (!this.instances.has(panel.id)) {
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
