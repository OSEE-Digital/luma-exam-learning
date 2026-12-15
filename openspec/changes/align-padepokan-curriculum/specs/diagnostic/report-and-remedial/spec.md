## Purpose

Turn Hari 0 Pre-Test results into a Hari 1 Diagnostic Report and automatically unlock Additional Materials targeted at each student's weak topics.

## ADDED Requirements

### Requirement: Diagnostic report from Hari 0 results

For an enrolled student with stored Hari 0 results, the system SHALL present a Diagnostic Report showing the total score, per-subtopic scores, and the weak topics derived from the synchronized result.

#### Scenario: Report shows scores and weak topics

- **WHEN** a student with stored Hari 0 results opens the Diagnostic Report
- **THEN** the report displays the total score, each available subtopic score, and the weak-topic tags

#### Scenario: Report pending before results arrive

- **WHEN** a student has not yet had a Hari 0 result synchronized
- **THEN** the report shows a pending state and does not fabricate scores or weak topics

#### Scenario: Student cannot view another student's report

- **WHEN** a student requests a Diagnostic Report belonging to another student
- **THEN** the system denies access

### Requirement: Hari 1 Live Briefing with report availability

Hari 1 SHALL present the Live Briefing together with the Diagnostic Report so the student can review their starting point before beginning the Hari 2–6 daily nodes.

#### Scenario: Hari 1 shows briefing and diagnostic entry

- **WHEN** an enrolled student reaches Hari 1
- **THEN** the day view exposes the Live Briefing action and the Diagnostic Report, or its pending state when results are not yet available

### Requirement: Automatic Additional Materials unlock

When a Diagnostic Report becomes available for a student's cycle, the system SHALL automatically unlock the Additional Materials node for that student, without requiring manual staff action.

#### Scenario: Materials unlock after result synchronization

- **WHEN** a valid Hari 0 result is stored and the Diagnostic Report becomes available
- **THEN** the student's Additional Materials node is unlocked automatically

#### Scenario: Unlock is idempotent

- **WHEN** the same Hari 0 result is redelivered or the report is reopened
- **THEN** the Additional Materials unlock remains in place and is not duplicated

#### Scenario: No unlock without diagnostic data

- **WHEN** no valid Hari 0 result exists for a student
- **THEN** the student's weak-topic-based Additional Materials remain locked, and the student sees a pending explanation

### Requirement: Dynamic remedial selection by weak topic

The Additional Materials unlocked for a student SHALL be selected dynamically from available LMS learning content based on the student's weak-topic tags, with a general fallback when weak topics are unavailable.

#### Scenario: Remedial materials match weak topics

- **WHEN** a student's Hari 0 result includes weak-topic tags that map to available learning content
- **THEN** the Additional Materials node presents remedial content for those weak topics rather than a single static assignment

#### Scenario: Fallback when weak topics are insufficient

- **WHEN** a student has a valid Hari 0 result but no weak-topic tags map to available content
- **THEN** the Additional Materials node falls back to a general remedial set and remains marked as unlocked

#### Scenario: Updated results refresh remedial selection

- **WHEN** a corrected or updated Hari 0 result is synchronized for the same student and cycle
- **THEN** the Additional Materials selection reflects the updated weak topics without losing completed progress records
