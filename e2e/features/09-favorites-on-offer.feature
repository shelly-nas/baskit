@FR-010
Feature: Favorites on offer
  When something you buy often is on offer, Products shows it first.
  Which offers exist changes every week, so the scenario takes a product
  that is on offer now and makes it a favorite.

  Scenario: A favorite on offer shows on the Products tab
    Given I am signed in with a new account named "Sam"
    And a product on offer now is one of my favorites
    When I open Baskit again
    And I go to the products
    Then I see that favorite under "Your favorites on offer"

  Scenario: Put a favorite on offer on a list from the tag in the add field
    Given I am signed in with a new account named "Roos"
    And a product on offer now is one of my favorites
    And I have a list called "Weekend" with "Brood"
    When I open the list "Weekend"
    And I tap the favorite on offer from the add field
    Then that favorite is on the list

  Scenario: The Favorites tab counts the favorites on offer and shows where
    Given I am signed in with a new account named "Noor"
    And a product on offer now is one of my favorites
    When I open Baskit again
    Then the Favorites tab says 1 favorite is on offer
    When I open the "Favorites" tab
    And I tap that favorite
    Then I see the supermarket that has it on offer

  Scenario: Search a product in Favorites and follow exactly that product
    Given I am signed in with a new account named "Ilse"
    And a product is on offer now
    When I open the "Favorites" tab
    And I search that product in Favorites
    And I open it and favorite this product
    And I clear the search
    Then I see that favorite in my favorites
    When I tap that favorite
    Then I see the supermarket that has it on offer

  Scenario: Rename a favorite with a swipe right, remove it with a swipe left
    Given I am signed in with a new account named "Daan"
    And "Pindakaas" is one of my favorites
    When I open Baskit again
    And I open the "Favorites" tab
    And I swipe the favorite "Pindakaas" to the right
    And I rename it to "Pindakaas crunchy"
    Then I see the favorite "Pindakaas crunchy"
    When I swipe the favorite "Pindakaas crunchy" to the left
    Then I no longer see the favorite "Pindakaas crunchy"
