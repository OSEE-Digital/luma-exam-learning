## Purpose

Gives teachers a monitoring dashboard to track each student in the active cycle across daily materials, quiz results, live-class attendance, and voucher status.

## ADDED Requirements

### Requirement: Active-cycle student list

The teacher dashboard SHALL list the students currently running in a 7-day cycle, scoped to the logged-in teacher's assigned students.

#### Scenario: Lists own active students

- **WHEN** a teacher opens the monitoring dashboard
- **THEN** only students currently in an active cycle assigned to that teacher are listed

### Requirement: Per-day status matrix

For each listed student the dashboard SHALL show Day 1 through Day 7 status, including materials completed, quiz scores, video-conference attendance, and voucher claim status.

#### Scenario: Per-day matrix shown

- **WHEN** a teacher opens a student's monitoring view
- **THEN** Day 1–7 status is shown for that student

#### Scenario: Quiz results shown

- **WHEN** a student has completed a daily quiz
- **THEN** the teacher sees the quiz result for that day

#### Scenario: Attendance and voucher status shown

- **WHEN** a student has class attendance and voucher state recorded
- **THEN** the teacher sees attendance and voucher status for the relevant days

### Requirement: Teacher access isolation

A teacher SHALL only access monitoring data for students assigned to them.

#### Scenario: Cannot view another teacher's student

- **WHEN** a teacher requests monitoring data for a student not assigned to them
- **THEN** the system denies access with `403`
