## Purpose

Lets students mark each Hari 2–6 Roblox Fun Activity node complete by entering a valid Redeem Code from the Roblox Map, with secure code management and idempotent redemption.

## ADDED Requirements

### Requirement: Roblox Fun Activity node

Each Hari 2–6 day SHALL include a Roblox Fun Activity node that requires a Redeem Code from the Roblox Map to mark the activity complete.

#### Scenario: Activity prompts for redeem code

- **WHEN** an enrolled student opens an unlocked Roblox Fun Activity node
- **THEN** the node presents the redeem-code input and instructions for obtaining the code from the Roblox Map

#### Scenario: Activity completion recorded

- **WHEN** a student enters a valid redeem code for that activity
- **THEN** the Roblox Fun Activity node is marked complete for that student and day

### Requirement: Redeem code validation and single use

The system SHALL validate redeem codes server-side and SHALL prevent invalid, replayed, or cross-student misuse of a single-use code.

#### Scenario: Invalid code rejected

- **WHEN** a student submits a code that does not exist, is expired, or is not assigned to that student or cycle
- **THEN** the system rejects the code with a clear message and does not mark the node complete

#### Scenario: Duplicate submission is idempotent

- **WHEN** a student submits the same valid code again for an already completed activity
- **THEN** the system keeps the node complete and does not create a duplicate redemption

#### Scenario: Another student cannot reuse a redeemed code

- **WHEN** a different student submits a code already redeemed by another student
- **THEN** the system rejects the submission and does not mark the node complete

### Requirement: Code issuance and management

Authorized teachers or admins SHALL be able to issue, import, and monitor Roblox redeem codes associated with the intended student, cycle, or day, without exposing codes outside owner-scoped views.

#### Scenario: Staff issues codes for a cycle day

- **WHEN** an authorized teacher or admin generates or imports redeem codes for a cycle day
- **THEN** the codes are stored securely and become available for redemption by the intended students

#### Scenario: Student cannot view others' codes

- **WHEN** a student requests redeem-code management or another student's code
- **THEN** the system denies access and does not expose the code

### Requirement: Redeem Code MVP boundary

The Roblox Fun Activity MVP SHALL operate entirely through LMS-issued redeem-code validation and SHALL NOT require a live Roblox API integration.

#### Scenario: Fun Activity works without Roblox integration

- **WHEN** the Roblox API is unavailable or not configured
- **THEN** students can still complete the Roblox Fun Activity node by entering a valid LMS-issued redeem code
