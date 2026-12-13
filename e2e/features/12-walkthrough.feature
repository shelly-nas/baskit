Feature: How Baskit works
  A walkthrough lights up one part of the app at a time and explains it. A
  new account gets it once; the profile has it for later.

  Scenario: Walk through Baskit from the profile
    Given I am signed in with a new account named "Wim"
    When I go to my profile
    And I open the walkthrough "How Baskit works"
    Then Baskit shows me around, starting with "Welcome to Baskit"
    When I go through the whole walkthrough
    Then I see my lists
