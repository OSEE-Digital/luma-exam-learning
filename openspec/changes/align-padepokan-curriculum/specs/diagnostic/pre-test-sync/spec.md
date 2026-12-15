## Purpose

Provides Hari 0 Pre-Test access through the existing Mock-up system and synchronizes each student's total score, per-subtopic scores, and weak-topic tags into the LMS for diagnostic and remedial use.

## ADDED Requirements

### Requirement: Hari 0 Pre-Test access via Mock-up deep link

The system SHALL provide an enrolled student with an authenticated single sign-on or deep link from the LMS to the Hari 0 Mock-up Pre-Test, retaining the existing Mock-up voucher access flow.

#### Scenario: Enrolled student opens the pre-test

- **WHEN** an enrolled student activates the Hari 0 Pre-Test action
- **THEN** the system opens the Mock-up Pre-Test for that student through an authenticated deep link without requiring a separate manual login

#### Scenario: Unauthorized access is denied

- **WHEN** a user without an active enrollment or valid session requests a Hari 0 pre-test link for a student
- **THEN** the system denies the request and does not expose the student's link or scores

### Requirement: Score and weak-topic synchronization

The system SHALL accept Hari 0 Pre-Test results containing a total score, per-subtopic scores, and weak-topic tags, and SHALL store them against the correct student and cycle.

#### Scenario: Valid pre-test result stored

- **WHEN** a valid Hari 0 result with total score, per-subtopic scores, and weak-topic tags is received for an enrolled student
- **THEN** the LMS stores the result and makes it available to the diagnostic report and remedial material selection

#### Scenario: Invalid result rejected

- **WHEN** a result is missing the student identifier, total score, or required subtopic data, or contains invalid score values
- **THEN** the system rejects the result and reports the validation error without changing existing stored results

#### Scenario: Duplicate delivery does not duplicate data

- **WHEN** the same pre-test result is delivered more than once for the same student and attempt reference
- **THEN** the system treats it idempotently and stores only one authoritative result

### Requirement: Recommended sync transports with CSV fallback

The system SHALL support result synchronization through an API/webhook transport as the recommended path and SHALL support CSV import as an operational fallback for the pilot.

#### Scenario: Webhook result accepted

- **WHEN** a signed API/webhook payload containing a valid pre-test result is received
- **THEN** the system verifies the request and stores the result using the same validation and idempotency rules

#### Scenario: CSV fallback imported

- **WHEN** an authorized teacher or admin imports a CSV file containing pre-test results
- **THEN** the system validates each row, stores valid results, and reports rejected rows with reasons

#### Scenario: Unauthenticated or unsigned sync rejected

- **WHEN** a sync request fails authenticity verification or is not authorized for import
- **THEN** the system rejects the request and stores no result

### Requirement: Compatibility with existing Mock-up voucher flow

The Hari 0 Pre-Test integration SHALL NOT remove or invalidate the existing Mock-up voucher behavior from the WIKI cohort flow.

#### Scenario: Existing voucher remains usable

- **WHEN** an enrolled student opens the existing Mock-up voucher view
- **THEN** the voucher code, expiry status, and `osee.co.id` guidance remain available as before
