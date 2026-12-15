## Purpose

Handles the Hari 7 Mock-up Post-Test result, presents a before/after score comparison against Hari 0, and automatically issues a certificate when the student's cycle progress reaches 100%.

## ADDED Requirements

### Requirement: Hari 7 Post-Test via Mock-up

The system SHALL provide the Hari 7 Mock-up Post-Test through the existing Mock-up access flow and SHALL ingest its total score, per-subtopic scores, and weak-topic tags using the same synchronization contract as the Hari 0 Pre-Test.

#### Scenario: Post-test result synchronized

- **WHEN** a valid Hari 7 Post-Test result is delivered for an enrolled student
- **THEN** the system stores it against the student and cycle and uses it for comparison and progress calculation

#### Scenario: Duplicate post-test delivery is idempotent

- **WHEN** the same Hari 7 result is delivered more than once for the same student and attempt reference
- **THEN** the system stores only one authoritative result

### Requirement: Hari 0 vs Hari 7 comparison

The system SHALL display a before/after score comparison for a student using their Hari 0 Pre-Test and Hari 7 Post-Test results.

#### Scenario: Comparison shows total and subtopic changes

- **WHEN** a student has both Hari 0 and Hari 7 results
- **THEN** the system displays a comparison chart or equivalent view of total scores and per-subtopic changes between Hari 0 and Hari 7

#### Scenario: Missing baseline handled

- **WHEN** a student has a Hari 7 result but no stored Hari 0 result
- **THEN** the comparison shows the post-test score with a clear note that the Hari 0 baseline is unavailable instead of inventing a baseline

#### Scenario: Pending post-test handled

- **WHEN** a student has a Hari 0 result but no Hari 7 result yet
- **THEN** the comparison shows the pre-test baseline and a pending state for the post-test

### Requirement: Automatic certificate at 100% progress

The system SHALL automatically issue a certificate to a student when the cycle's computed progress reaches 100% under the active completion policy.

#### Scenario: Certificate issued at full progress

- **WHEN** a student's cycle progress reaches 100%
- **THEN** the system automatically issues a certificate for that student and cycle and makes it available in the student's account

#### Scenario: Certificate not issued below full progress

- **WHEN** a student's cycle progress is less than 100%
- **THEN** no certificate is issued

#### Scenario: Repeated progress events do not duplicate certificates

- **WHEN** progress reaches 100% and subsequent completion or result events are recorded
- **THEN** the system keeps a single certificate for that student and cycle

#### Scenario: Student can access only their certificate

- **WHEN** a student requests a certificate belonging to another student
- **THEN** the system denies access
