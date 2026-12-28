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

  @quick-install
  Scenario: Install the missing Vine's dictionary from Word Study
    Given the Vine's dictionary is missing and its download is simulated
    When I install the Vine's dictionary from Word Study
    Then the Vine's index is generated automatically without reopening Word Study

  @quick-install
  Scenario: Show the Vine's section when no entry matches
    Given the Vine's dictionary is missing and its download is simulated
    And the Vine's index has no matching entry
    When I install the Vine's dictionary from Word Study
    Then the Vine's section explains that no entry matches

  @quick-install
  Scenario: Generate the Vine's index after leaving the Word Study entry
    Given the Vine's dictionary is missing and its download is simulated
    When I install Vine's and leave the Word Study entry before the dialog closes
    Then the Vine's index is generated in the background

  @quick-install
  Scenario: Retry a failed automatic Vine's index generation
    Given the Vine's dictionary is missing and its download is simulated
    And automatic Vine's index generation will fail
    When I install the Vine's dictionary from Word Study
    Then the Vine's index generation can be retried

  @cached-strongs
  Scenario: Strong's mouseover works after restoring a cached tab and word study panel
    Given I open the book selection menu
    And I select the book Ephesians
    And the book of Ephesians is opened in the current tab
    And the word study panel and tab are saved for startup
    When the application is reloaded
    Then the cached tab supports Strong's mouseover in the restored word study panel
    And clicking a Strong's word pauses mouseover until the pointer leaves its verse text
    And a physical Strong's word click pauses mouseover until the pointer leaves its verse text
    And selecting another verse enables Strong's mouseover without leaving it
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
