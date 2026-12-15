## Purpose

Provides a Quizizz-style quiz practice session that lets a student learn from the question bank by answering a bounded set of questions with scoring and feedback.

## ADDED Requirements

### Requirement: Bounded session from the bank

A quiz session SHALL draw between 10 and 20 questions from the question bank (current rotation where applicable).

#### Scenario: Session size is bounded

- **WHEN** a student starts a quiz session
- **THEN** the session contains between 10 and 20 questions drawn from the bank

#### Scenario: Questions come from the bank

- **WHEN** a quiz session is created
- **THEN** its questions are selected from the question bank rather than arbitrary client input

### Requirement: Server-authoritative scoring with feedback

Quiz answers SHALL be graded on the server, and after the session the student SHALL see their score and per-question feedback.

#### Scenario: Server grades answers

- **WHEN** a student submits answers
- **THEN** correctness and score are decided by the server, not by the client

#### Scenario: Feedback after the session

- **WHEN** the quiz session ends
- **THEN** the student sees the final score and feedback for the questions

### Requirement: Session integrity

A quiz session SHALL be resumable and SHALL NOT double-count answers when a submission is retried.

#### Scenario: Resume a session

- **WHEN** a student reopens an in-progress quiz session
- **THEN** the session resumes at the correct position

#### Scenario: Idempotent submission

- **WHEN** the same answer submission is retried
- **THEN** it is counted once

### Requirement: Engagement elements

The quiz session SHALL present gamified elements consistent with the Quizizz-style reference (per-question feedback, score, and a streak indicator).

#### Scenario: Score and streak are visible

- **WHEN** a student answers questions in a session
- **THEN** the current score and streak are shown during play
