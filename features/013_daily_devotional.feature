# This file is part of Ezra Bible App.
#
# Copyright (C) 2026 Ezra Bible App Development Team
#
# Ezra Bible App is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 2 of the License, or
# (at your option) any later version.

Feature: Daily devotional panel
  Scenario: Browse devotional readings
    Then devotional modules and calendar navigation work independently of dictionaries

  Scenario: Devotional titles are shown as bold paragraphs
    Then devotional title markup is formatted as bold paragraphs

  Scenario: Copy the current devotional reading
    Then the devotional copy button copies the reading and handles unavailable content and errors

  Scenario: Devotional text follows the configured content font
    Then the devotional reading uses the same configured font as the dictionary

  Scenario: Module controls follow dictionary panel conventions
    Then the devotional module selector and information button work like the dictionary controls

  Scenario: Date navigation buttons match the application
    Then devotional date buttons use application button styling and navigate dates

  Scenario: Navigate devotional dates with arrow keys
    Then arrow keys navigate devotional dates without changing the selected module

  Scenario: Feature availability and assistant lifecycle
    Then the devotional feature controls its panel and assistant without interrupting an installation

  Scenario: Whole-chapter scripture links
    Then devotional chapter references expand using the active translation

  Scenario: Full-chapter links open the Bible chapter in a new tab
    Then a full-chapter devotional link opens the chapter in a new tab

  Scenario: Multi-chapter links open the first chapter in a new tab
    Then a multi-chapter devotional link opens its first chapter in a new tab

  Scenario: Removal errors are visible
    Then a failed devotional removal is not reported as successful

  Scenario: Panel layout adapts to the available space
    Then the devotional reading remains visible in desktop and portrait layouts

  Scenario: Long readings scroll independently of navigation controls
    Then long devotional readings can be scrolled in desktop and portrait layouts

  Scenario: Options menu button styling
    Then the devotional configuration button matches the other module configuration buttons
