# Backend

The backend API lives in `apps/api` and is built with **ESM Node.js (`>= 24.21`)**, **Express 5**, **Prisma 7**, **Zod 4**, and **`jose`**.

## Module Structure

The API is organized into **14 domain modules** plus shared infrastructure and background jobs:

| Module | Responsibility |
| :--- | :--- |
| `auth` | Credential login, onboarding/first access, logout, token refresh, and QR login |
| `sessions` | Connected device listing, naming, and revocation |
| `credentials` | Participant account creation, roles, credential codes, and profile/phone |
| `departments` | Ministry creation, leadership, roles/functions, and membership |
| `availabilities` | Weekly availability grids for volunteers |
| `unavailabilities` | Specific date/range absences |
| `recurring-events` | Recurring worship services and church events |
| `agenda` | Annual Agenda events and 1-hour reminder lead-time configuration |
| `schedules` | Monthly roster generation, manual/auto assignment, confirmation, and QR check-in |
| `demands` | Ministry task assignments, deadlines, and completion state |
| `songs` | Worship repertoire, Deezer/LRCLIB/ReccoBeats metadata, lyrics, and setlists |
| `change-requests` | Absence notices and replacement workflows |
| `notifications` | In-app notifications and Web Push subscriptions |
| `system` | Health check, runtime status, and maintenance mode configuration |

## Shared Helpers & Security Modules

- **`shared/deviceLimit.js`**: Enforces `MAX_DEVICES = 4` per user under transactional row locks.
- **`shared/primaryDevice.js`**: Implements the `PRIMARY_CLAIM_WINDOW_MS` (`10 min`) protection window around primary device claims and revocations.
- **`qr-login`**: Handles `SERVUS:LOGIN:` QR login creation, status polling (2s intervals, 2m TTL), and approval with `FOR UPDATE`.
- **`check-in-qr.js`**: Generates and verifies `SERVUS:CI:` attendance check-in payloads encrypted with `AES-256-GCM`, signed with `HMAC-SHA256`, and verified with `crypto.timingSafeEqual`.

## Background Jobs

The API runs **6 scheduled background jobs**, including:

- **`sessions.cleanup.js`**: Periodically purges expired `RefreshToken` and `QrLoginRequest` records.
- Schedule reminders, check-in opening alerts (`NotificationType.CHECK_IN_REMINDER`), unconfirmed-presence alerts, and recurring event maintenance tracked with `JobMarker`.

## Data Model Overview

```mermaid
erDiagram
    Credential ||--o{ RefreshToken : "has sessions"
    Credential ||--o{ QrLoginRequest : "approves"
    Credential ||--o{ CredentialDepartment : "belongs to"
    Department ||--o{ CredentialDepartment : "contains"
    Department ||--o{ Schedule : "organizes"
    Schedule ||--o{ CredentialSchedule : "assigns"
    Credential ||--o{ CredentialSchedule : "serves in"
    Department ||--o{ Demand : "tracks"
    Department ||--o{ Song : "maintains"
```

### Key Schema Details & Auxiliary Entities

- **`Credential`**: Includes `phone` (optional/collected on first access for non-admin/non-dev users, private to the owner).
- **`RefreshToken`**: Tracks `primaryAt` and `deviceName` to support device management and the 4-device limit.
- **`QrLoginRequest`**: Ephemeral cross-device QR login authorization record.
- **`Schedule`**: Includes `requireCheckInQr` to toggle whether QR code check-in is mandatory for a given event.
- **`CredentialDepartment`** & **`CredentialSchedule`**: Join entities modeling per-ministry memberships/roles and individual roster assignments/confirmations.
- **`JobMarker`** & **`SystemConfig`**: Internal tracking for background job runs and system-wide settings (such as maintenance mode).
- **`NotificationType.CHECK_IN_REMINDER`**: Triggers notifications 10 minutes before a schedule starts when check-in opens.
