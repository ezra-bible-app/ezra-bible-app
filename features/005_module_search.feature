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

# features/005_module_search.feature

Feature: Module search
  In order to do find topical material
  I can perform a fulltext search on a module

  Scenario: Basic search
    Given I open the search menu
    And I enter the term "faith"
    And I select the search scope "BIBLE"
    And I select the search results display mode "current-tab"
    When I perform the search
    Then the tab title is "Search: faith [KJV]"
    And there are 338 search results

  Scenario: Search within the current book
    Given I open the book selection menu
    And I select the book Ephesians
    And I open the search menu
    And I enter the term "faith"
    And I select the search scope "CURRENT_BOOK"
    And I select the search results display mode "current-tab"
    When I perform the search
    Then the tab title is "Search: faith [KJV]"
    And there are 10 search results
    And all search results are from the book Ephesians

  Scenario: Copy search results with references before the verse text
    Given I open the search menu
    And I enter the term "godhead"
    And I select the search scope "BIBLE"
    And I select the search results display mode "current-tab"
    When I perform the search
    Then there are 3 search results
    And copying the search results with references first preserves their order
