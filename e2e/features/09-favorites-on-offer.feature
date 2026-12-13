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

  Scenario: A favorite for one product is kept apart and only looks at its store
    Given I am signed in with a new account named "Ilse"
    And a product on offer now is one of my favorites, at its store only
    When I open Baskit again
    And I open the "Favorites" tab
    Then I see that favorite under "One product at one store", only at its store
    When I tap that favorite at its store
    Then I see the supermarket that has it on offer
