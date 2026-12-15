## Purpose

Gates cohort enrollment behind a lynk.id payment so that only students with a confirmed payment are placed into a learning cycle, with safe and repeatable handling of payment callbacks.

## ADDED Requirements

### Requirement: Registration requires payment

Student registration SHALL create a payment order, and the account SHALL remain pending (not enrolled) until that payment is confirmed.

#### Scenario: Unpaid student cannot start

- **WHEN** a registered `murid` with an unpaid order opens the roadmap
- **THEN** access is blocked and the student is shown a payment prompt instead of the roadmap

#### Scenario: Paid student is enrolled

- **WHEN** the order for a registered student is confirmed as paid
- **THEN** the student becomes eligible for cycle assignment

### Requirement: Idempotent payment confirmation

Payment confirmation callbacks SHALL be idempotent: receiving the same successful callback more than once SHALL NOT create duplicate enrollments or duplicate credit.

#### Scenario: Duplicate callback

- **WHEN** the same paid callback is received twice for one order
- **THEN** exactly one enrollment is created and order state remains paid

### Requirement: Payment lifecycle states

Orders SHALL have a status of `pending`, `paid`, `failed`, or `refunded`, and only `paid` orders SHALL trigger enrollment.

#### Scenario: Failed payment

- **WHEN** a payment fails
- **THEN** the order status is `failed`, the student is not enrolled, and a retry is offered

#### Scenario: Refunded payment

- **WHEN** a paid order is refunded
- **THEN** the order status is `refunded` and the student is excluded from active monitoring
