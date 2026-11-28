#  This file is part of Ezra Bible App.
#
#  Copyright (C) 2019 - 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
#
#  Ezra Bible App is free software: you can redistribute it and/or modify
#  it under the terms of the GNU General Public License as published by
#  the Free Software Foundation, either version 2 of the License, or
#  (at your option) any later version.
#
#  Ezra Bible App is distributed in the hope that it will be useful,
#  but WITHOUT ANY WARRANTY; without even the implied warranty of
#  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
#  GNU General Public License for more details.
#
#  You should have received a copy of the GNU General Public License
#  along with Ezra Bible App. See the file LICENSE.
#  If not, see <http://www.gnu.org/licenses/>.

# features/003_bible_browsing.feature

Feature: Bible browsing
  In order to do study the text of a book
  I can open the book for browsing

  Scenario: Basic browsing
    Given I open the book selection menu
    When I select the book Ephesians
    Then the tab title is "Ephesians [KJV]"
    And the book of Ephesians is opened in the current tab
  
  @reset-book-loading-mode-after-scenario
  Scenario: Chapter-based browing
    Given I open the options dialog
    And I set the book loading option to "Open all books chapter-wise"
    And I open the book selection menu
    When I select the book Ephesians
    Then the tab title is "Ephesians [KJV]"
    And Ephesians chapter 1 is opened in the current tab
    When I click on chapter 3
    Then Ephesians chapter 3 is opened in the current tab

  @inline-book-menu
  Scenario: Toggle the book menu in empty tabs
    Given the empty tab book menu is disabled
    And I open a new empty tab
    Then the inline book menu is hidden
    When the empty tab book menu is enabled
    Then the inline book menu and help text are visible
    When the empty tab book menu is disabled
    Then the inline book menu is hidden

  @inline-book-menu
  Scenario: Navigation pane is visible in every quickly opened empty tab
    Given the empty tab book menu is enabled
    And book and chapter navigation is enabled
    When I open a new empty tab
    Then the navigation pane is displayed in that tab
    When I open a new empty tab
    Then the navigation pane is displayed in that tab
    When I open a new empty tab
    Then the navigation pane is displayed in that tab
    When I open a new empty tab
    Then the navigation pane is displayed in that tab

  @inline-book-menu
  Scenario: Navigation pane respects its setting in new and reselected tabs
    Given the empty tab book menu is enabled
    And book and chapter navigation is enabled
    And I open a new empty tab
    And I open a new empty tab
    When book and chapter navigation is disabled
    And I return to the previous empty tab
    Then the navigation pane is hidden in that tab
    When I open a new empty tab
    Then the navigation pane is hidden in that tab

  @inline-book-menu
  Scenario: Select a book from the empty tab book menu
    Given the empty tab book menu is enabled
    And chapter selection before loading is disabled
    And I open a new empty tab
    Then the inline book menu and help text are visible
    When I select Genesis from the inline book menu
    Then Genesis is loaded in that tab and the inline book menu is hidden
    When I open a new empty tab
    Then the inline book menu and help text are visible
    And the inline book links have transparent borders
    And available inline book links use a pointer cursor
    And the inline testament divider is horizontal between the book lists
    When I open the regular book menu in the current tab
    Then the regular book menu is visible
    And the regular book links retain their menu borders
    And the regular testament divider is vertical
    When I select Ephesians from the regular book menu
    Then Ephesians is loaded in that tab and the inline book menu is hidden

  @inline-book-menu
  Scenario: Select a recent passage from the empty tab book menu
    Given the empty tab book menu is enabled
    And chapter selection before loading is disabled
    And recent passages are available
    And I open a new empty tab
    Then recent passages are displayed horizontally in the tab
    When I select a recent passage from the inline book menu
    Then Genesis is loaded in that tab and the inline book menu is hidden

  @inline-book-menu
  Scenario: Select a chapter from the regular book menu
    Given the empty tab book menu is enabled
    And chapter selection before loading is enabled
    And I open a new empty tab
    When I open the regular book menu in the current tab
    And I select Genesis from the regular book menu
    Then regular chapter selection is visible
    And regular chapter links retain their styles across themes and screen sizes

  @inline-book-menu
  Scenario: Select a chapter from the empty tab book menu
    Given the empty tab book menu is enabled
    And chapter selection before loading is enabled
    And I open a new empty tab
    And the inline book menu and help text are visible
    When I select Genesis from the inline book menu
    Then inline chapter selection is visible
    And the inline chapter links keep their size when highlighted
    And inline chapter links retain their styles across themes and screen sizes
    When I return to the inline book list
    Then the inline book menu and help text are visible
    When I select Genesis from the inline book menu
    And I select chapter 2 from the inline book menu
    Then Genesis chapter 2 is loaded in that tab and the inline book menu is hidden
