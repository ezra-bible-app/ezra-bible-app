# This file is part of Ezra Bible App.
#
# Copyright (C) 2019 - 2026 Ezra Bible App Development Team
#
# Ezra Bible App is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 2 of the License, or
# (at your option) any later version.

Feature: Tool panel registration
  Scenario: Panels are registered without editing HTML
    Then the existing tool panel buttons and panels are registered in order
    And panel definitions are registered from their initialized components
    And a programmatically registered panel can be rendered and initialized
    And the panel registry rejects invalid registrations and retries failed initialization
    And panel instances are available only after successful initialization
    And word study links invoke their panel actions

  Scenario: Panel buttons retain their visual states
    Then panel buttons show hover, active, suppressed hover and disabled styles

  Scenario: Panel stylesheets are managed by the registry
    Then existing panel stylesheets are loaded in the correct cascade position
    And panel stylesheet loading validates definitions and handles shared and missing files
    And panel styles match the original cascade in desktop and mobile layouts

  Scenario: Panel availability is configurable without teardown
    Then disabling panels preserves controllers and chooses an available panel
    And registry settings preserve unknown panels and serialize changes
    And registry availability persists through the settings backend
    And failed panel settings are reported without changing availability
    And panel selection failures roll back configuration changes
    And disabled panel links show a notification without opening the panel
    And startup ignores unavailable saved panel selections
    And contextual availability respects disabled panels

  Scenario: Tagging feature classes control panels and tagging controls
    Then changing the tagging feature class updates availability without changing panel settings
    And feature changes preserve a persistently disabled panel

  Scenario: Commentary settings allow changing module order
    Then commentary settings preserve and apply custom module order

  Scenario: Dictionary context search uses verse references and whole words
    Then dictionary context search ranks relevant references and words
    And dictionary context search uses only matching-language Bible text
    And related entries are available only for English dictionaries
    And dictionary context search is disabled on mobile
    And the related entries section releases space when no verse is selected
    And the related entries scrollbar aligns with the dictionary list
    And dictionary details fit when related entries are visible

  Scenario: Related entries show selected verse ranges
    Then the related entries heading follows the selected verses

  Scenario: Panel startup without a native backend
    Then panel configuration uses defaults when no settings backend is available
    And tag retrieval handles an unavailable database backend
    And local module retrieval handles an unavailable native backend
