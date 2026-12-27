# This file is part of Ezra Bible App.
#
# Copyright (C) 2019 - 2026 Ezra Bible App Development Team
#
# Ezra Bible App is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 2 of the License, or
# (at your option) any later version.

Feature: Word study panel
  @quick-install
  Scenario: Install missing Strong's dictionaries from Word Study help
    Given the Word Study dictionaries are missing and downloads are simulated
    When I install the missing Word Study dictionaries
    Then both dictionaries are installed and Word Study help is updated

  @quick-install
  Scenario: Install only the missing Strong's dictionary
    Given the Greek Word Study dictionary is installed and downloads are simulated
    When I install the missing Word Study dictionaries
    Then only the Hebrew dictionary is downloaded and Word Study help is updated

  @cached-strongs
  Scenario: Strong's mouseover works after restoring a cached tab and word study panel
    Given I open the book selection menu
    And I select the book Ephesians
    And the book of Ephesians is opened in the current tab
    And the word study panel and tab are saved for startup
    When the application is reloaded
    Then the cached tab supports Strong's mouseover in the restored word study panel
    And the cached tab supports Strong's mouseover after reopening the word study panel

  @cached-strongs
  Scenario: Strong's mouseover works when the word study panel is opened after startup
    Given I open the book selection menu
    And I select the book Ephesians
    And the book of Ephesians is opened in the current tab
    And the word study panel and tab are saved for startup
    And the word study panel is closed before startup
    When the application is reloaded
    And I open the word study panel after startup
    Then the cached tab supports Strong's mouseover in the restored word study panel
