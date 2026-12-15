## Purpose

Manages `osee.co.id` vouchers for the mock test (Day 1) and the official TOEFL ITP test (Day 7), including code delivery, expiry, status, and administrative distribution.

## ADDED Requirements

### Requirement: Two voucher types per student

Each enrolled student SHALL be eligible for exactly one Mockup voucher (used from Day 1) and one Official TOEFL ITP voucher (used from Day 7).

#### Scenario: Student sees both vouchers

- **WHEN** an enrolled student opens their voucher page
- **THEN** the Mockup voucher and the Official TOEFL ITP voucher are both listed with their state

### Requirement: Copy and direct link

The student voucher view SHALL display the voucher code with a one-click copy action and a direct link to `https://osee.co.id` with a short guide on how to enter the voucher.

#### Scenario: Copy voucher code

- **WHEN** a student activates copy on a voucher code
- **THEN** the full code is copied to the clipboard

#### Scenario: Link to osee.co.id with guide

- **WHEN** a student opens the voucher page
- **THEN** a link to `https://osee.co.id` and a short entry guide are shown

### Requirement: Expiry and status

The Official voucher SHALL expire at Day 1 plus 30 days, and each voucher SHALL display an automatically computed status of `Aktif`, `Sudah Dipakai`, or `Kadaluarsa`.

#### Scenario: Official voucher expiry date

- **WHEN** a student's Day 1 is known
- **THEN** the Official voucher expiry is shown as Day 1 + 30 days

#### Scenario: Expired status

- **WHEN** the current date passes the voucher expiry
- **THEN** the voucher status shows `Kadaluarsa`

#### Scenario: Used status

- **WHEN** a voucher has been marked as used
- **THEN** the voucher status shows `Sudah Dipakai`

### Requirement: Admin voucher management

An `admin` SHALL be able to upload voucher codes obtained from `osee.co.id` and assign them to students or cycles, and the system SHALL track usage and expiry for each voucher.

#### Scenario: Upload a batch of codes

- **WHEN** an `admin` uploads a list of voucher codes with a type
- **THEN** the codes are stored as available inventory of that type

#### Scenario: Assign voucher to a student

- **WHEN** an `admin` assigns an available voucher of that type to an enrolled student
- **THEN** the voucher appears in that student's voucher view

#### Scenario: Usage is tracked

- **WHEN** a voucher is marked used
- **THEN** the admin monitor reflects the used status and the assignment records it

### Requirement: Voucher confidentiality

A student SHALL only ever see their own voucher codes; voucher codes SHALL NOT be exposed to other students or to unauthorized roles.

#### Scenario: Student cannot see another student's code

- **WHEN** a student requests voucher data
- **THEN** only that student's assigned vouchers and codes are returned
