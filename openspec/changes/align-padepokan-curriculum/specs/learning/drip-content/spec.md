## Purpose

Controls when Hari 2–6 daily nodes become available to students, supporting completion-based and daily 00:00 WIB time-based drip policies with a configurable, server-enforced default.

## ADDED Requirements

### Requirement: Server-enforced drip locking

The system SHALL enforce drip content locking on the server so that a locked node's content and completion actions are unavailable even if a client requests them directly.

#### Scenario: Locked node denied on direct request

- **WHEN** a student requests the content or completion action of a locked node
- **THEN** the server denies access and returns the lock state and the prerequisite needed to unlock it

#### Scenario: Unlocked node remains accessible

- **WHEN** a node satisfies the active drip policy
- **THEN** the student can open its content and record completion

### Requirement: Completion-based drip policy (recommended default)

The system SHALL default to completion-based drip locking, where a student's next node or day unlocks after the required preceding node or day is completed.

#### Scenario: Next node unlocks after completion

- **WHEN** a student completes the prerequisite node under the completion-based policy
- **THEN** the next node unlocks for that student

#### Scenario: Incomplete prerequisite blocks unlock

- **WHEN** a student has not completed the prerequisite node under the completion-based policy
- **THEN** the next node stays locked

### Requirement: Time-based daily 00:00 WIB policy

When the time-based policy is active, the system SHALL unlock each day's nodes at the start of that blueprint day in Asia/Jakarta time (00:00 WIB), regardless of prior completion.

#### Scenario: Day unlocks at 00:00 WIB

- **WHEN** the current time reaches 00:00 WIB on a blueprint day under the time-based policy
- **THEN** that day's nodes become available

#### Scenario: Day stays locked before 00:00 WIB

- **WHEN** a blueprint day has not yet started in Asia/Jakarta time under the time-based policy
- **THEN** that day's nodes remain locked

### Requirement: Configurable policy per cycle

The active drip policy SHALL be configurable per cycle, with completion-based as the default when no policy is configured.

#### Scenario: Cycle override selects time-based policy

- **WHEN** an admin configures a cycle to use the time-based policy
- **THEN** node availability for students in that cycle follows the daily 00:00 WIB policy

#### Scenario: Missing configuration uses completion-based default

- **WHEN** a cycle has no explicit drip policy configuration
- **THEN** the system applies the completion-based policy

### Requirement: Non-regressive compatibility with existing content

Enabling blueprint drip locking SHALL NOT retroactively lock or hide content that was already accessible under the existing WIKI roadmap flow.

#### Scenario: Legacy accessible content stays accessible

- **WHEN** a student has an existing WIKI day or assignment that was already available before blueprint drip was enabled
- **THEN** that existing content remains accessible and its completion status is preserved
