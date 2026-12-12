# This file is part of Ezra Bible App.
#
# Copyright (C) 2019 - 2026 Ezra Bible App Development Team
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 2 of the License, or
# (at your option) any later version. See the file LICENSE.

Feature: Android toolbar spacing
  Scenario: Insets-aware toolbar spacing adapts to fullscreen and the keyboard
    Then mobile toolbar spacing matches the window insets and display mode

  Scenario: The mobile options menu covers the toolbar and fills the safe area
    Then the mobile options menu fills the available screen
