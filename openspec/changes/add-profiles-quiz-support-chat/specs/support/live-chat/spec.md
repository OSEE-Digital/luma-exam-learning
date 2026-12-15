## Purpose

Gives students an in-app popup chat to reach a teacher or admin for help, acting as a communication bridge when the webapp has problems, with optional delivery to WhatsApp via AnyChat.

## ADDED Requirements

### Requirement: Student popup chat with recipient choice

A student SHALL be able to open a live-chat popup and choose whether to message a teacher or an admin.

#### Scenario: Open chat and select recipient

- **WHEN** a student opens the support chat
- **THEN** the student can choose a teacher or an admin as the recipient

#### Scenario: Send a message

- **WHEN** a student sends a message
- **THEN** the message is submitted to the chosen recipient through the support channel

### Requirement: AnyChat / WhatsApp delivery

The system SHALL deliver support messages to the recipient's WhatsApp through AnyChat using an OSEE Digital sender account, performed server-side.

#### Scenario: Message forwarded to WhatsApp

- **WHEN** a student sends a support message while AnyChat is configured
- **THEN** the message is forwarded to WhatsApp through AnyChat using the configured sender account

#### Scenario: Integration unavailable fallback

- **WHEN** the AnyChat integration is not configured or fails
- **THEN** the message is still captured and the student is informed of the delivery status

### Requirement: Secret-safe configuration

AnyChat/OSEE Digital credentials SHALL be read from server-side environment/secret storage and SHALL NOT be exposed to the client or committed to the repository.

#### Scenario: Credentials never sent to client

- **WHEN** the client interacts with the support chat
- **THEN** no AnyChat credentials or API keys are transmitted to or readable by the client

#### Scenario: No secrets in repository

- **WHEN** the feature is configured
- **THEN** credentials live only in environment/secret storage, not in tracked files

### Requirement: Abuse protection and privacy

Support chat SHALL require authentication, SHALL be rate-limited, and SHALL avoid logging message bodies with identifying data by default.

#### Scenario: Unauthenticated request rejected

- **WHEN** an unauthenticated request hits the support endpoint
- **THEN** it is rejected with `401`

#### Scenario: Rate limit enforced

- **WHEN** a client sends an excessive number of messages
- **THEN** further messages are throttled
