@FR-003
Feature: Shopping lists
  Lists are kept in the account, so they are the same on every device.

  Background:
    Given I am signed in with a new account named "Hanna"

  Scenario: Create a list and add items
    When I create a list called "Weekend"
    And I add "Coffee" to the list
    And I add "Bread" to the list
    Then the list "Weekend" has 2 items

  Scenario: Check off an item
    Given I have a list called "Weekend" with "Coffee"
    When I open the list "Weekend"
    And I check off "Coffee"
    Then I see "Completed (1)"

  Scenario: Lists stay in the order I drag them in
    Given I have a list called "Supermarket" with "Coffee"
    And I have a list called "Drogisterij" with "Shampoo"
    When I go to my lists
    And I hold the list "Supermarket" and drag it to the top
    And "Toothpaste" is added to the list "Drogisterij" on another device
    And I close Baskit and open it again
    And I go to my lists
    Then my lists are in the order "Supermarket, Drogisterij"

  Scenario: Lists are kept in the account
    Given I have a list called "Weekend" with "Coffee"
    When I sign out and sign in again
    And I open the list "Weekend"
    Then I see "Coffee"

  Scenario: Add an item again from the suggestions
    Given I have a list called "Weekend" with "Coffee"
    And I open the list "Weekend"
    When I check off "Coffee"
    And I type "cof" to add an item
    And I pick the suggestion "Coffee"
    Then "Coffee" is on the list again, not checked off

