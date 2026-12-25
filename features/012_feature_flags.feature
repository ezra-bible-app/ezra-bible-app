# This file is part of Ezra Bible App.
#
# Ezra Bible App is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 2 of the License, or
# (at your option) any later version.

Feature: Feature flags
  Scenario: Bundled configuration controls tagging availability at startup
    Then the tagging interface matches the bundled feature configuration
    And invalid feature configuration is rejected

  Scenario: Shared preferences are migrated without overwriting separate values
    Then legacy tag and note preferences migrate independently

  Scenario: Tag and note text sizes can be controlled independently
    Then tag and note text resizing works independently

  Scenario: Tag and note typefaces can be controlled independently
    Then tag and note typefaces can be saved independently
