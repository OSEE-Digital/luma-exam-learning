## Purpose

Defines the Padepokan Hari 0–7 day structure, the five-node Hari 2–6 daily learning path, the 45-minute mixed-media session template, and compatibility with the existing WIKI roadmap and question bank.

## ADDED Requirements

### Requirement: Blueprint day structure Hari 0–7

The student learning home SHALL present the blueprint day structure: Hari 0 Pre-Test, Hari 1 Live Briefing and Diagnostic Report, Hari 2–6 daily learning nodes, and Hari 7 Post-Test.

#### Scenario: Student sees the complete blueprint sequence

- **WHEN** an enrolled student opens the learning home
- **THEN** Hari 0 through Hari 7 are represented with their blueprint roles and the student's current day is identifiable

#### Scenario: Hari 0 precedes daily learning

- **WHEN** a student has not completed the Hari 0 Pre-Test
- **THEN** the learning home identifies Hari 0 Pre-Test as the diagnostic starting step and shows the state of Hari 1–7 without hiding them

### Requirement: Five nodes per day on Hari 2–6

Each day from Hari 2 through Hari 6 SHALL contain five nodes in order: Listening (45 minutes), Structure (45 minutes), Written (45 minutes), Additional Materials, and Roblox Fun Activity.

#### Scenario: Hari 2–6 shows all five nodes

- **WHEN** an enrolled student opens Hari 2, Hari 3, Hari 4, Hari 5, or Hari 6
- **THEN** the day displays Listening, Structure, Written, Additional Materials, and Roblox Fun Activity nodes

#### Scenario: Core subject nodes show their duration

- **WHEN** the Listening, Structure, or Written node is displayed
- **THEN** the node is presented as a 45-minute learning session

#### Scenario: Existing bank content feeds subject nodes

- **WHEN** subject learning content or question-bank rotation content is available for the cycle
- **THEN** the Listening, Structure, and Written nodes use the available LMS content for their subject without requiring duplicate authoring

### Requirement: 45-minute session template

Each core subject node SHALL follow a standard 45-minute session template consisting of a video, a reading or cheat sheet, an audio/listening drill with a transcript toggle, and a mini-quiz of 5–10 questions with automatic correction and instant explanations.

#### Scenario: Video supports YouTube Unlisted or Vimeo

- **WHEN** a session template includes video content
- **THEN** the video is playable in the LMS from a YouTube Unlisted or Vimeo source and degrades with a clear message if the source is unavailable

#### Scenario: Reading or cheat sheet displays

- **WHEN** a session template includes reading content
- **THEN** the reading or cheat sheet is available as web text or an in-app PDF viewer

#### Scenario: Audio drill toggles transcript

- **WHEN** a student uses the audio/listening drill
- **THEN** the audio has playback controls and a transcript toggle that shows or hides the transcript

#### Scenario: Mini-quiz auto-corrects with instant explanation

- **WHEN** a student submits an answer in a mini-quiz with 5–10 questions
- **THEN** the system corrects the answer and shows an explanation immediately, and displays the quiz result when completed

#### Scenario: Template content validation fails closed

- **WHEN** a session node is missing required template parts or its quiz has outside the 5–10 question range
- **THEN** the system flags the node as invalid for publishing instead of presenting incomplete required content

### Requirement: Compatibility with existing WIKI roadmap and Task 1–3

The blueprint day structure SHALL layer onto the existing WIKI Day 1–7 roadmap, roles, materials, quizzes, question bank, vouchers, profile, chat, and monitoring without breaking those flows.

#### Scenario: Existing roadmap remains accessible

- **WHEN** an enrolled student or staff member opens an existing WIKI roadmap path
- **THEN** the existing day view, assignments, quizzes, vouchers, and monitoring remain available

#### Scenario: Existing progress is preserved

- **WHEN** the blueprint view is enabled for a student with existing Task 1–3 progress
- **THEN** prior material, quiz, and day completion records are not reset or reassigned to different activities
