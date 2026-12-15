## Purpose

Provides a curated, subject-tagged question bank that automatically rotates once per cycle (weekly, anchored to Sunday early morning WIB) and fills students' self-learning days, so every cycle shows a fresh, non-repeating set.

## ADDED Requirements

### Requirement: Normalized question bank

The system SHALL store bank items with a stable id, a subject tag (Listening Comprehension, Structure, Written Expression, or Reading Comprehension), the item payload, and its answer key, ingested from the curriculum documents.

#### Scenario: Item readable with subject

- **WHEN** a bank item is ingested
- **THEN** it can be retrieved by id with its subject tag and answer key intact

#### Scenario: Invalid item rejected at ingestion

- **WHEN** a bank item is missing a required field or a valid subject
- **THEN** ingestion fails closed and reports the offending item

### Requirement: Student dashboard shows the current slice

For an enrolled student, each self-learning day SHALL display bank items from the **current rotation** for the relevant subjects.

#### Scenario: Self-learning day shows four subjects

- **WHEN** an enrolled student opens a self-learning day
- **THEN** items for the four subjects of the current rotation are shown

#### Scenario: Unenrolled student sees no slice

- **WHEN** a student without an active enrollment requests bank content
- **THEN** no bank slice is served

### Requirement: Weekly rotation per cycle

The active bank SHALL advance exactly once per cycle (one week), and a given student SHALL see the same set for the whole cycle.

#### Scenario: Stable within a cycle

- **WHEN** a student views the bank twice within the same cycle
- **THEN** the same items are shown both times

#### Scenario: Different next cycle

- **WHEN** a new cycle begins
- **THEN** the rotated set differs from the previous cycle until the pool is exhausted

### Requirement: Sunday early-morning boundary (WIB)

The new rotation SHALL take effect from Sunday early morning WIB; before that moment the previous rotation remains active.

#### Scenario: Before boundary keeps prior set

- **WHEN** the time is still Saturday (WIB)
- **THEN** the previous rotation is served

#### Scenario: From Sunday early morning the set advances

- **WHEN** the time reaches the defined Sunday early-morning boundary (WIB)
- **THEN** the next rotation becomes active

### Requirement: No premature repeats

Rotation SHALL NOT repeat an item while unexhausted items remain; once the pool is exhausted it SHALL wrap.

#### Scenario: Consecutive cycles are disjoint until exhaustion

- **WHEN** bank capacity supports N non-overlapping rotations
- **THEN** the first N cycles do not repeat an item, and the next cycle wraps

### Requirement: Administrative visibility

Teachers/admins SHALL be able to view the bank inventory, the current rotation index, and the per-cycle mapping.

#### Scenario: Admin inspects current rotation

- **WHEN** an admin opens the bank view
- **THEN** the bank inventory and the current rotation mapping are shown

#### Scenario: Student cannot manage the bank

- **WHEN** a student requests bank management
- **THEN** access is denied
