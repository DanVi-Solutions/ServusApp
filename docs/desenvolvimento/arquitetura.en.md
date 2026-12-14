# Architecture

Servus is organized as an **npm workspaces monorepo** separating the REST API, the Next.js PWA frontend, and shared packages.

## Monorepo Structure

```text
ServusApp/
├── apps/
│   ├── api/                 # Express 5 + Prisma 7 + PostgreSQL REST API
│   └── web/                 # Next.js 16 App Router + React 19 PWA
└── packages/
    └── jest-presets/        # Shared Jest test presets (e.g., packages/jest-presets/node)
```

## Component Overview

```mermaid
flowchart LR
    User["User (Browser / PWA)"] --> Web["apps/web\nNext.js 16 + React 19"]
    Web -->|"REST + Bearer JWT / Refresh Cookie"| API["apps/api\nExpress 5 (15 modules)"]
    API -->|"Prisma 7"| DB[("PostgreSQL")]
    API -->|"6 Background Jobs"| Jobs["Schedulers & Maintenance"]
    API -->|"VAPID"| Push["Web Push Service"]
    API -->|"Metadata / Lyrics / Audio"| Music["Deezer / LRCLIB / ReccoBeats"]
```

- **Backend (`apps/api`)**: 15 domain modules (`auth`, `sessions`, `credentials`, `departments`, `availabilities`, `unavailabilities`, `recurring-events`, `agenda`, `schedules`, `demands`, `songs`, `change-requests`, `notifications`, `reports`, `system`), 6 background jobs, Web Push delivery, and integrations with Deezer, LRCLIB, and ReccoBeats.
- **Frontend (`apps/web`)**: 17 feature modules built on Next.js 16 App Router, React 19, CSS Modules, and native/fallback QR code scanning.

## Authentication Flows

### Passwordless Credential Login

Users authenticate with an individual credential code rather than an email/password pair:

```mermaid
sequenceDiagram
    actor U as User
    participant W as Web App
    participant A as API (auth)
    participant D as PostgreSQL

    U->>W: Enter credential code
    W->>A: Send credential code
    A->>D: Verify hashed credential code
    A->>D: Enforce 4-device limit (SELECT ... FOR UPDATE) & store RefreshToken
    A-->>W: Access JWT (15m) + HttpOnly Refresh Cookie (30d)
    W-->>U: Redirect to onboarding (if first access) or dashboard
```

### QR Code Login (Cross-Device)

When signing in on a second device (such as a church tablet or desktop), the user can authorize the session from an already authenticated device:

```mermaid
sequenceDiagram
    actor U as User
    participant New as New Device
    participant Auth as Authenticated Device
    participant A as API (auth / qr-login)
    participant D as PostgreSQL

    New->>A: Request QR login session
    A->>D: Create QrLoginRequest (TTL 2m)
    A-->>New: Return token (SERVUS:LOGIN:...)
    New->>U: Render QR Code
    loop Every 2s (until 2m TTL expires)
        New->>A: Poll QR login status
    end
    U->>Auth: Scan QR Code with camera
    Auth->>A: Approve QR login session (FOR UPDATE)
    A->>D: Mark QrLoginRequest authorized & issue session
    New->>A: Next poll succeeds
    A-->>New: Access JWT + Refresh Token
```

## Security & Concurrency Decisions

| Area | Design Decision |
| :--- | :--- |
| **Credential codes** | Stored hashed in the database (`Credential`), never in plaintext. |
| **Session & token rotation** | Short-lived Access JWT (`15m`) paired with rotating `30d` `RefreshToken` records. |
| **Connected device limit** | Strict cap of **4 simultaneous devices** per account (`MAX_DEVICES = 4`), enforced transactionally with `SELECT ... FOR UPDATE` to prevent race conditions. |
| **Primary device protection** | Newly linked devices enter a `10 min` primary-claim window (`PRIMARY_CLAIM_WINDOW_MS`) before managing or disconnecting other devices. |
| **Attendance Check-in QR** | Encrypted payload prefixed with `SERVUS:CI:`, protected with **AES-256-GCM** and **HMAC-SHA256**, and validated using **`timingSafeEqual`** against timing attacks. |
| **Camera permissions** | Explicit HTTP security header `Permissions-Policy: camera=(self)` on the web application to restrict camera access strictly to the app origin. |
