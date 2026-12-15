## Purpose

Provides in-app video-conference classes for the live sessions on Day 1, Day 3, and Day 5, with audio/video, screen share, chat, and automatic attendance recording.

## ADDED Requirements

### Requirement: In-app class join

On Day 1, Day 3, and Day 5 the roadmap SHALL provide a "Masuk Kelas" action that opens the class video conference inside the webapp without requiring the student to install a separate application.

#### Scenario: Class days offer join

- **WHEN** the current day is Day 1, Day 3, or Day 5
- **THEN** the roadmap shows a "Masuk Kelas" action for that day

#### Scenario: Join works in a mobile browser

- **WHEN** a student enables "Masuk Kelas" on a mobile browser
- **THEN** the class opens in-app without a required app install

### Requirement: Class interaction features

The live class SHALL support teacher and student camera and microphone, screen sharing so the teacher can present materials or questions, and a text chat for the class.

#### Scenario: Teacher shares screen

- **WHEN** the teacher starts screen sharing
- **THEN** class participants can view the shared screen

#### Scenario: Class chat

- **WHEN** a participant sends a chat message
- **THEN** other participants in the class see the message

### Requirement: Free and mobile-light operation

The video-conference solution SHALL be free to use and SHALL operate acceptably in a mobile browser without forcing a native install.

#### Scenario: Mobile-light constraint observed

- **WHEN** a student joins from a mobile browser
- **THEN** the class loads and runs without a forced install and within acceptable responsiveness

### Requirement: Automatic attendance

Joining a scheduled session SHALL record attendance for that student and day, and the recorded attendance SHALL be visible on the teacher's monitoring view.

#### Scenario: Join records attendance

- **WHEN** a student joins the Day 3 class
- **THEN** attendance is recorded for that student on Day 3

#### Scenario: Teacher sees attendance

- **WHEN** a teacher views monitoring for a student who joined the class
- **THEN** the class attendance for that day is shown
