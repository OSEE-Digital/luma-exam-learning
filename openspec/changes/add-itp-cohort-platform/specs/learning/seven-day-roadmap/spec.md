## Purpose

Provides the student's primary Day 1–7 roadmap view so each student knows exactly what to do each day of the cycle and can see their current progress.

## ADDED Requirements

### Requirement: Seven-day roadmap display

The student home SHALL present Day 1 through Day 7 with the correct activity type per day: Day 1 Mockup + Video Conference, Day 2 self-learning (4 subjects), Day 3 Video Conference + self-learning, Day 4 self-learning, Day 5 Video Conference + self-learning, Day 6 Post-Test, Day 7 Official TOEFL ITP test.

#### Scenario: Roadmap shows seven days with correct types

- **WHEN** an enrolled student opens the roadmap
- **THEN** seven day entries are shown with the activity types defined for each day

### Requirement: Current day and per-day completion

The roadmap SHALL compute the student's current cycle day from the Day 1 date and the current date (WIB), and SHALL show a completion status for each day.

#### Scenario: Current day computed from Day 1

- **WHEN** the current WIB date is Day 3 relative to the student's Day 1
- **THEN** Day 3 is highlighted as the current day

#### Scenario: Completed days are marked

- **WHEN** all required activities for a day are completed
- **THEN** that day is shown as completed

### Requirement: Day-specific actions

Each day SHALL expose only the actions available for that day (open assigned materials, start quiz, join class, claim voucher), gated by availability and timing.

#### Scenario: Class days expose join action

- **WHEN** the current day is Day 1, Day 3, or Day 5
- **THEN** the roadmap offers a "Masuk Kelas" action for that day

#### Scenario: Voucher days expose voucher actions

- **WHEN** the student is on Day 1 or Day 7
- **THEN** the roadmap exposes the relevant voucher (Mockup or Official) action

### Requirement: Roadmap access control

Only a paid, enrolled `murid` SHALL access their own roadmap.

#### Scenario: Unenrolled student blocked

- **WHEN** a student without an active enrollment requests the roadmap
- **THEN** the roadmap is not served and the student is guided to enrollment/payment
