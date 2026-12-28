# This file is part of Ezra Bible App.
#
# Copyright (C) 2019 - 2026 Ezra Bible App Development Team
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 2 of the License, or
# (at your option) any later version. See the file LICENSE.

Feature: Mobile toolbar and options menu layout
  Scenario: Insets-aware toolbar spacing adapts to fullscreen and the keyboard
    Given the toolbar layout cases cover mobile window insets and display modes
    When the toolbar is rendered for each layout case
    Then toolbar spacing matches the window insets and display mode

  Scenario: The mobile options menu covers the toolbar and fills the safe area
    Given the options menu layout cases cover mobile viewports and safe areas
    When the options menu is opened and scrolled in each layout case
    Then the options menu fills the available screen with extra bottom padding
