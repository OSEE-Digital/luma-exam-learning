## Purpose

Lets each student and teacher personalize their identity with a nickname and a chosen avatar character, shown consistently across the product.

## ADDED Requirements

### Requirement: Set nickname and avatar

A student or teacher SHALL be able to set a nickname (2–40 characters) and choose one avatar from a predefined character set, persisted to their account.

#### Scenario: Student updates profile identity

- **WHEN** a student saves a valid nickname and a chosen avatar
- **THEN** the profile reflects the new nickname and avatar

#### Scenario: Teacher updates profile identity

- **WHEN** a teacher saves a valid nickname and a chosen avatar
- **THEN** the teacher profile reflects the new nickname and avatar

### Requirement: Consistent display

The chosen avatar SHALL be shown consistently wherever the user is represented (shell, chat, and teacher monitoring), falling back to a default avatar when none is chosen.

#### Scenario: Avatar appears in chat and monitoring

- **WHEN** a user with a chosen avatar appears in chat or on the teacher monitoring view
- **THEN** the chosen avatar is displayed

#### Scenario: Default avatar fallback

- **WHEN** a user has not chosen an avatar
- **THEN** a default avatar is shown

### Requirement: Validation and authorization

The system SHALL reject nicknames outside 2–40 characters and avatars outside the predefined set, and SHALL allow a user to edit only their own identity.

#### Scenario: Invalid avatar rejected

- **WHEN** a user submits an avatar id not in the predefined set
- **THEN** the request is rejected with a validation error

#### Scenario: Cannot edit another user

- **WHEN** a user attempts to change another user's nickname or avatar
- **THEN** the request is denied
