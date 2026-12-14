# Backend

The backend API lives in `apps/api` and is built with **ESM Node.js (`>= 24.21`)**, **Express 5**, **Prisma 7**, **Zod 4**, and **`jose`**.

## Module Structure

The API is organized into **15 domain modules** plus shared infrastructure and background jobs:

| Module | Responsibility |
| :--- | :--- |
| `auth` | Credential login, onboarding/first access, logout, token refresh, and QR login |
| `sessions` | Connected device listing, naming, and revocation |
| `credentials` | Participant account creation, roles, credential codes, and profile/phone |
| `departments` | Ministry creation, leadership, roles/functions, and membership |
| `availabilities` | Weekly availability grids for volunteers |
| `unavailabilities` | Specific date/range absences |
| `recurring-events` | Recurring worship services and church events |
| `agenda` | Annual Agenda events, multi-day periods, and per-ministry lead time (`leadMinutes`) |
| `schedules` | Monthly rosters, multi-day sub-schedules, manual/auto fill, confirmation, and QR check-in |
| `demands` | Ministry task assignments, deadlines, and completion state |
| `songs` | Worship repertoire, Deezer/LRCLIB/ReccoBeats metadata, lyrics, and setlists |
| `change-requests` | Absence notices and replacement workflows |
| `notifications` | In-app notifications and Web Push subscriptions |
| `reports` | Consolidated operational metrics and 12-month monthly snapshots for leadership |
| `system` | Health check, runtime status, and maintenance mode configuration |

## Shared Helpers & Security Modules

- **`shared/deviceLimit.js`**: Enforces `MAX_DEVICES = 4` per user under transactional row locks.
- **`shared/primaryDevice.js`**: Implements the `PRIMARY_CLAIM_WINDOW_MS` (`10 min`) protection window around primary device claims and revocations.
- **`qr-login`**: Handles `SERVUS:LOGIN:` QR login creation, status polling (2s intervals, 2m TTL), and approval with `FOR UPDATE`.
- **`check-in-qr.js`**: Generates and verifies `SERVUS:CI:` attendance check-in payloads encrypted with `AES-256-GCM`, signed with `HMAC-SHA256`, and verified with `crypto.timingSafeEqual`.
- **`schedules.subschedules.js` & `schedules.attendance.js`**: Manage daily sub-schedules for multi-day events and the extended confirmation/check-in window (`checkInWindowOf(scheduleAt, endsAt)`, closing at `23:59` of the schedule's last day).
- **`reports/reports.snapshots.js`**: Captures and retains monthly report snapshots per ministry (`SNAPSHOT_RETENTION_MONTHS = 12`, via `captureSnapshotsBefore` and `pruneOldSnapshots`).

## Background Jobs

The API runs **6 scheduled background jobs**, including:

- **`schedules.cleanup.js`**: Captures `MonthlyReportSnapshot` metrics (`captureSnapshotsBefore`), purges schedules from previous cycles, and prunes snapshots older than 12 months (`pruneOldSnapshots`).
- **`sessions.cleanup.js`**: Periodically purges expired `RefreshToken` and `QrLoginRequest` records.
- **`agenda.jobs.js`**, notifications (`NotificationType.CHECK_IN_REMINDER`), and recurring event maintenance tracked with `JobMarker`, using per-ministry `AgendaEventDepartment.leadMinutes`.

## Data Model Overview

```mermaid
erDiagram
    Credential ||--o{ RefreshToken : "has sessions"
    Credential ||--o{ QrLoginRequest : "approves"
    Credential ||--o{ CredentialDepartment : "belongs to"
    Department ||--o{ CredentialDepartment : "contains"
    Department ||--o{ Schedule : "organizes"
    Department ||--o{ MonthlyReportSnapshot : "monthly snapshots"
    Schedule ||--o{ Schedule : "sub-schedules"
    Schedule ||--o{ CredentialSchedule : "assigns"
    Credential ||--o{ CredentialSchedule : "serves in"
    Department ||--o{ Demand : "tracks"
    Department ||--o{ Song : "maintains"
```

### Key Schema Details & Auxiliary Entities

- **`Credential`**: Includes `phone` (optional/collected on first access for non-admin/non-dev users, private to the owner).
- **`RefreshToken`**: Tracks `primaryAt` and `deviceName` to support device management and the 4-device limit.
- **`QrLoginRequest`**: Ephemeral cross-device QR login authorization record.
- **`Schedule`**: Includes `endsAt`, `isMultiDay`, `parentScheduleId` (self-relation `ScheduleSubSchedules` for daily sub-schedules), and `requireCheckInQr` to toggle mandatory QR code check-in.
- **`RecurringEvent` & `AgendaEvent`**: Store end times via `RecurringEvent.endTimes` and `AgendaEvent.endsAt`.
- **`AgendaEventDepartment`**: Replaces the legacy 1-hour global toggle with per-ministry `leadMinutes` (default `60`).
- **`MonthlyReportSnapshot`**: Stores consolidated monthly ministry indicators (`schedulesCount`, `publishedSchedules`, `filledSchedules`, `totalAssignments`, `confirmedAssignments`, `checkedInAssignments`, `declinedAssignments`, `pendingChanges`, `noShowAssignments`, `activeMembersCount`) for up to 12 months.
- **`CredentialDepartment`** & **`CredentialSchedule`**: Join entities modeling per-ministry memberships/roles and individual roster assignments/confirmations.
- **`JobMarker`** & **`SystemConfig`**: Internal tracking for background job runs and system-wide settings (such as maintenance mode).
- **`NotificationType.CHECK_IN_REMINDER`**: Triggers notifications 10 minutes before a schedule starts when check-in opens.
