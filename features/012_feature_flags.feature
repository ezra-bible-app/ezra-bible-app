# This file is part of Ezra Bible App.
#
# Ezra Bible App is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 2 of the License, or
# (at your option) any later version.

Feature: Feature flags
  Scenario: Feature configuration is loaded from the application root
    Then feature configuration loads from the application root

  Scenario: Custom repository availability follows its feature flag
    Then custom repository management follows the feature flag
    And an open custom repository dialog closes when disabled

  Scenario: The empty panel strip releases its layout space
    Then the panel strip follows visible buttons in landscape and portrait

  Scenario: Bundled configuration controls tagging availability at startup
    Then the tagging interface matches the bundled feature configuration
    And invalid feature configuration is rejected

  Scenario: Bundled configuration controls word study availability at startup
    Then the word study interface matches the bundled feature configuration

  Scenario: Word study can be disabled and restored at runtime
    Then changing the word study feature class updates availability and cancels pending word information

  Scenario: Bundled configuration controls note files availability at startup
    Then the note files interface matches the bundled feature configuration

  Scenario: Note files can be disabled and restored at runtime
    Then changing the note files feature class preserves settings and closes open dialogs

  Scenario: The note files feature toggle makes the panel button available
    Then the note files toggle respects panel availability without opening the panel

  Scenario: Note-taking can be disabled and restored at runtime
    Then changing the note-taking feature class hides user and tag notes

  Scenario: Bundled configuration controls dictionary panel availability at startup
    Then the dictionary panel matches the bundled feature configuration

  Scenario: Dictionary panel availability responds to runtime feature changes
    Then changing the dictionary panel feature class preserves settings and blocks dictionary links

  Scenario: Bundled configuration controls commentary panel availability at startup
    Then the commentary panel matches the bundled feature configuration

  Scenario: Commentary panel availability responds to runtime feature changes
    Then changing the commentary panel feature class closes its settings and blocks commentary links

  Scenario: Bundled configuration controls compare translations availability at startup
    Then the compare translations panel matches the bundled feature configuration

  Scenario: Compare translations availability responds to runtime feature changes
    Then changing the compare translations feature class preserves panel settings

  Scenario: Bundled configuration controls BibleSync availability at startup
    Then the BibleSync interface matches the bundled feature configuration

  Scenario: BibleSync can be disabled and restored at runtime
    Then changing the BibleSync feature class stops sessions and preserves settings

  Scenario: Shared preferences are migrated without overwriting separate values
    Then legacy tag and note preferences migrate independently

  Scenario: Tag and note text sizes can be controlled independently
    Then tag and note text resizing works independently

  Scenario: Tag and note typefaces can be controlled independently
    Then tag and note typefaces can be saved independently
