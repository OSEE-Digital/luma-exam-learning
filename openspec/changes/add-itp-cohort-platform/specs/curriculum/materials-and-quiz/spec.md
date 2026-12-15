## Purpose

Lets teachers author self-learning materials (text, video, audio) and TOEFL ITP-format quizzes, and assign them to students, cycles, and cycle days so they appear in each student's roadmap.

## ADDED Requirements

### Requirement: Material types

Teachers SHALL be able to author materials of type `text`, `video`, or `audio`, each with a title and the appropriate content (body text or media reference), tagged to an ITP subject (Listening Comprehension, Structure, Written Expression, or Reading Comprehension).

#### Scenario: Create a text material

- **WHEN** a teacher creates a text material with a title, body, and subject
- **THEN** the material is saved and available for assignment

#### Scenario: Audio material is playable on mobile

- **WHEN** a student opens an assigned audio material on a mobile browser
- **THEN** the audio plays with a visible player and clear controls

### Requirement: ITP-format quiz

Quizzes SHALL support single-answer questions with options A–D, an ITP section classification, an optional time limit (timer), and SHALL reveal per-question feedback and explanation after the quiz is finished.

#### Scenario: Timed quiz with A–D options

- **WHEN** a student starts a quiz that has a time limit
- **THEN** the quiz presents A–D options and enforces the time limit

#### Scenario: Feedback after finishing

- **WHEN** a student finishes a quiz
- **THEN** the student sees per-question correctness and the explanation for each question

### Requirement: Teacher assignment

Teachers SHALL be able to assign materials and quizzes to a cycle, a specific day (Day 1–7), and/or specific students, and assigned content SHALL appear on the corresponding student's roadmap for that day.

#### Scenario: Assigned material appears on the day

- **WHEN** a teacher assigns a material to Day 2 of a cycle
- **THEN** enrolled students of that cycle see the material under Day 2

#### Scenario: Day 2 shows four subjects

- **WHEN** a student opens Day 2 self-learning
- **THEN** assigned content is grouped under the four ITP subjects for that day

### Requirement: Server-authoritative quiz grading

Quiz answers SHALL be graded on the server, and when a quiz timer expires the attempt SHALL be submitted automatically with the answers provided so far.

#### Scenario: Client cannot self-certify correctness

- **WHEN** a client submits answers
- **THEN** correctness is decided by the server, not by values supplied by the client

#### Scenario: Timer expiry submits attempt

- **WHEN** the quiz time limit expires
- **THEN** the attempt is submitted with the current answers and the timer cannot be extended by the client
