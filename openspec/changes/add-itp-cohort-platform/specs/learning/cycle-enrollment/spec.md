## Purpose

Places each enrolled student into a weekly 7-day learning cycle anchored to Monday (Asia/Jakarta) and records the student's Day 1 date, which anchors the roadmap and voucher expiry.

## ADDED Requirements

### Requirement: Weekly cycle definition

A learning cycle SHALL comprise exactly 7 working days, with Day 1 defined as the Monday of that cycle's week in Asia/Jakarta (WIB).

#### Scenario: Day 1 is a Monday

- **WHEN** a cycle is created for a given week
- **THEN** its Day 1 date is the Monday of that week in WIB

### Requirement: Enrollment cutoff rule

A student whose payment is confirmed on or before Sunday SHALL start Day 1 on the upcoming Monday; a student whose payment is confirmed after Sunday SHALL be assigned to the following week.

#### Scenario: Sunday registration starts next Monday

- **WHEN** a student's payment is confirmed on a Sunday
- **THEN** that student's Day 1 is the immediately following Monday

#### Scenario: Monday registration starts next week

- **WHEN** a student's payment is confirmed on a Monday or later in the week
- **THEN** that student's Day 1 is the Monday of the following week

### Requirement: Immutable Day 1 recording

On enrollment the system SHALL record the student's Day 1 date exactly once and SHALL NOT change it through later edits.

#### Scenario: Day 1 is fixed at enrollment

- **WHEN** a later administrative edit changes cycle metadata
- **THEN** the student's existing Day 1 date remains unchanged

### Requirement: Teacher pairing

Each enrollment SHALL reference an assigned teacher who can monitor the student.

#### Scenario: Enrolled student has a teacher

- **WHEN** a student is assigned to a cycle
- **THEN** the enrollment references a teacher and that teacher can see the student in monitoring

### Requirement: Admin cycle management

An `admin` SHALL be able to create cycles, assign students and teachers to cycles, and reassign a student when necessary.

#### Scenario: Admin assigns a student

- **WHEN** an `admin` assigns a paid student to an upcoming cycle
- **THEN** the enrollment is created with the correct Day 1 and teacher
