function createPanelFeatureTest(panelId, featureClass) {
  const registry = require('../../app/frontend/components/tool_panel/tool_panels.js');
  const root = document.documentElement;
  const buttons = document.getElementById('panel-buttons');
  const panel = registry.getInstance(panelId);
  const featureWasEnabled = root.classList.contains(featureClass);
  const activePanel = buttons.activePanel;
  const disabledPanels = Array.from(registry.disabledPanels);
  const button = buttons.querySelector(`[rel="${panelId}"]`);
  const panelElement = document.getElementById(panelId);

  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
    await registry.transition;
  };

  return {
    registry,
    panel,
    disabledPanels,
    async setFeatureEnabled(enabled, selectPanel=false) {
      root.classList.toggle(featureClass, enabled);
      await settle();
      if (selectPanel) await buttons._updatePanels(panelId, false);
    },
    getDisabledState(additionalState={}) {
      return {
        enabled: registry.isEnabled(panelId),
        active: buttons.activePanel,
        buttonHidden: getComputedStyle(button).display === 'none',
        panelHidden: getComputedStyle(panelElement).display === 'none',
        sameInstance: registry.getInstance(panelId) === panel,
        unchangedSettings: JSON.stringify(disabledPanels) === JSON.stringify(Array.from(registry.disabledPanels)),
        ...additionalState
      };
    },
    async restore() {
      root.classList.toggle(featureClass, featureWasEnabled);
      await settle();
      if (activePanel && registry.isEnabled(activePanel)) {
        await buttons._updatePanels(activePanel, false);
      }
    }
  };
}

module.exports = { createPanelFeatureTest };
