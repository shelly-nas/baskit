Feature: Notifications
  In the profile you pick your supermarkets and drugstores and what you want
  to hear about them. The browser's permission for notifications cannot be
  given in this run, so the scenario checks that the choices are kept.

  Scenario: Pick stores and what to hear about, and find them back
    Given I am signed in with a new account named "Pim"
    When I go to my profile
    And I pick "Jumbo" as one of my stores
    And I switch on "New offers"
    And I close Baskit and open it again
    And I go to my profile
    Then "Jumbo" is one of my stores
    And "New offers" is switched on
    And "Favorites on offer" is switched on
