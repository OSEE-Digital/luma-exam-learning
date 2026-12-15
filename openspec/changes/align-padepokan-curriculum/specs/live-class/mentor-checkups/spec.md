## Purpose

Provides the Hari 1 Live Briefing and Hari 3 & 6 Mentor Check-up live sessions with joinable video rooms and server-recorded attendance, while reconciling the existing Jitsi implementation with the blueprint's Zoom requirement.

## ADDED Requirements

### Requirement: Live session schedule

Each enrolled student's cycle SHALL include a Hari 1 Live Briefing and Mentor Check-ups on Hari 3 and Hari 6, each exposed from the corresponding day with a join action.

#### Scenario: Hari 1 exposes Live Briefing

- **WHEN** an enrolled student views Hari 1
- **THEN** the Live Briefing session is shown with its schedule and join action

#### Scenario: Hari 3 and Hari 6 expose Mentor Check-up

- **WHEN** an enrolled student views Hari 3 or Hari 6
- **THEN** a Mentor Check-up session is shown with its schedule and join action

#### Scenario: Unauthorized student cannot join another student's session

- **WHEN** a user without an active enrollment in the session's cycle requests to join
- **THEN** the system denies access

### Requirement: Live provider reconciliation

The system SHALL support the existing Jitsi-based live class as the default provider and SHALL allow a Zoom provider to be configured for Live Briefing and Mentor Check-up sessions without changing the student join flow.

#### Scenario: Existing Jitsi session remains joinable

- **WHEN** a session is configured with the existing Jitsi provider
- **THEN** the student can open and join the in-app video room as before

#### Scenario: Zoom-configured session uses Zoom join

- **WHEN** a session is configured with the Zoom provider and a valid meeting link is available
- **THEN** the student join action opens the configured Zoom meeting

#### Scenario: Missing meeting link handled safely

- **WHEN** a live session has no valid join target configured
- **THEN** the join action is unavailable with a clear status instead of opening a broken room

### Requirement: Server-recorded attendance

The system SHALL record attendance server-side when a student joins a live session and SHALL expose the attendance to authorized teachers in monitoring.

#### Scenario: Joining records attendance

- **WHEN** an enrolled student joins a scheduled Live Briefing or Mentor Check-up
- **THEN** the server records that the student attended the session

#### Scenario: Teacher sees session attendance

- **WHEN** an authorized teacher opens monitoring for a student in their cycle
- **THEN** the teacher can see attendance for the Live Briefing and Mentor Check-up sessions

#### Scenario: Attendance is not self-certified by the client

- **WHEN** a client submits a standalone attendance claim without joining through the session flow
- **THEN** the server does not treat the claim as attendance
