@FR-001
Feature: Admin
  Admins see who uses Baskit, can disable accounts and reset a forgotten password.

  Scenario: An admin sees the users overview
    Given I am signed in as "admin@baskit.demo"
    When I open the users overview
    Then I see "anna@baskit.demo" in the overview

  Scenario: An admin resets a forgotten password
    Given an account exists for "Hanna"
    And I am signed in as "admin@baskit.demo"
    When I reset the password of "Hanna"
    And I sign out
    And "Hanna" signs in with the temporary password
    Then I see the search screen

  Scenario: A normal user has no admin menu
    Given I am signed in as "anna@baskit.demo"
    When I go to my profile
    Then I do not see "Users and usage"
