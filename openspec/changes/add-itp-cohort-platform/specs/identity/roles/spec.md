## Purpose

Defines the three platform roles — Murid (student), Guru (teacher), and Admin — and enforces role-aware authentication, profile, navigation, and authorization so each role reaches only the surfaces it is allowed to use.

## ADDED Requirements

### Requirement: Single role per account

Every account SHALL have exactly one role drawn from `murid`, `guru`, or `admin`. New self-registrations SHALL default to `murid`, and the authenticated profile SHALL expose the account's role.

#### Scenario: New registrant becomes a student

- **WHEN** a new user completes registration
- **THEN** the account role is `murid` and the profile response includes `role: "murid"`

#### Scenario: Unauthenticated access is rejected

- **WHEN** a protected API request arrives without a valid session
- **THEN** the system responds `401` and no role-scoped data is returned

### Requirement: Role-based authorization

The system SHALL deny access to teacher-only and admin-only resources unless the session role matches, and SHALL deny cross-role access with `403`.

#### Scenario: Student blocked from teacher resources

- **WHEN** a `murid` requests a teacher-only endpoint
- **THEN** the system responds `403`

#### Scenario: Teacher scoped to own students

- **WHEN** a `guru` requests their student list
- **THEN** the response contains only students assigned to that teacher

### Requirement: Role-aware landing and navigation

After authentication the system SHALL route each role to its default home: `murid` to the 7-Day Roadmap, `guru` to the monitoring dashboard, and `admin` to the admin console, and SHALL expose only navigation items permitted for the role.

#### Scenario: Each role lands on its home

- **WHEN** a user logs in
- **THEN** `murid` sees the roadmap, `guru` sees the monitoring dashboard, and `admin` sees the admin console

### Requirement: Admin user management

An `admin` SHALL be able to create and manage `guru` and `murid` accounts and change account roles.

#### Scenario: Admin creates a teacher

- **WHEN** an `admin` creates a teacher account
- **THEN** the account exists with role `guru` and can authenticate

#### Scenario: Admin changes a role

- **WHEN** an `admin` changes an account role
- **THEN** subsequent authorizations use the new role
