@FR-011
Feature: Offer hints and comparing products
  An item on a list that is on offer somewhere gets a hint; picking an offer
  notes it behind the item without replacing it. A search in Offers compares
  every matching product by price per kilo, litre or piece. An item that no
  store sells (a typo, usually) is marked. Which offers exist
  changes every week, so the scenarios take a product that is on offer now.

  Scenario: An item on offer gets a hint, and picking an offer keeps the item
    Given I am signed in with a new account named "Lotte"
    And I have a list "Weekend" with a product that is on offer now
    When I open the list "Weekend"
    And I open the offer hint of that product
    And I pick the first offer
    Then that product is on the list with the offer noted behind it

  Scenario: Compare products by price per unit
    Given I am signed in as "anna@baskit.demo"
    When I search the offers for "melk"
    Then I see the products ranked by price per unit

  Scenario: An item no store sells is marked
    Given I am signed in with a new account named "Sem"
    And I have a list called "Weekend" with "Xqzvwk"
    When I open the list "Weekend"
    Then "Xqzvwk" is marked as not found in any store
