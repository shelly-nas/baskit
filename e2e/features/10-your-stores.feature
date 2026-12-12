Feature: Your stores
  In the profile you set per store how often you shop there: My store,
  Sometimes or Never. It counts in the whole app: a store set to Never is
  left out of the offers, the search and the hints on your lists.

  Scenario: Set how often I shop at a store, and find it back
    Given I am signed in with a new account named "Pim"
    When I go to my profile
    And I set "Jumbo" to "My store"
    And I set "Lidl" to "Never"
    And I close Baskit and open it again
    And I go to my profile
    Then "Jumbo" is set to "My store"
    And "Lidl" is set to "Never"
    When I go to the offers
    Then I see no store filter for "Lidl"
