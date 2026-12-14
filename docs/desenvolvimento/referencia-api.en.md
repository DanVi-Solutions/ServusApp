# API Reference

Servus exposes a RESTful JSON API powered by Express 5. An interactive **OpenAPI / Swagger UI** is available in local development at:

```text
http://localhost:3333/docs
```

## Authentication & Tokens

- **Access Token**: Short-lived **JWT (`15m`)**, sent in the `Authorization: Bearer <token>` header.
- **Refresh Token**: Long-lived rotating token (**`30d`**), stored via HttpOnly cookie and tracked per connected device (`RefreshToken`, up to **4 devices** per user).

## Standard Error Format & HTTP Status Codes

| Status | Meaning |
| :--- | :--- |
| `400` | Bad Request / malformed input |
| `401` | Unauthenticated or expired/invalid token |
| `403` | Authenticated user lacks required role or ministry scope |
| `404` | Resource not found |
| `409` | State or uniqueness conflict (e.g., schedule time conflict or device limit reached) |
| `422` | Zod schema validation failure |
| `429` | Rate limit exceeded for the target scope |
| `503` | Service unavailable — notably returned with `MAINTENANCE_MODE` when maintenance mode is active |

## Rate Limiting Scopes

The API applies **12 rate-limit scopes** depending on route sensitivity and throughput needs (requests per window across buckets of **1500**, **400**, **300**, **120**, **120**, **30**, **30**, **30**, **20**, **10**, **10**, and **10** requests). Authentication, QR polling, check-in validation, and public endpoints use tighter bounds than authenticated read operations.

## Endpoint Groups

All 15 domain modules plus health checks are mounted under the following route prefixes:

| Prefix | Module / Purpose |
| :--- | :--- |
| `/health` | Service and database health check |
| `/system` | System status, maintenance mode (`MAINTENANCE_MODE`), and runtime configuration |
| `/auth` | Credential login, first-access onboarding, token refresh, logout, and QR login (`SERVUS:LOGIN:`) |
| `/sessions` | Connected device listing, renaming, and disconnection (up to 4 devices) |
| `/credentials` | Account lifecycle, roles, credential codes, and owner-only profile phone |
| `/departments` | Ministry management, leadership assignment, and ministry functions |
| `/schedules` | Monthly schedules, multi-day sub-schedules (`POST /schedules/:id/sub-schedules`), team assignment, confirmation, and QR check-in (`SERVUS:CI:`) |
| `/change-requests` | Absence notices and substitute selection workflows |
| `/availabilities` | Weekly volunteer availability slots |
| `/unavailabilities` | Planned absences and date blocks |
| `/agenda` | Public and internal Annual Agenda events (`startsAt`, `endsAt`, per-ministry `leadMinutes`) |
| `/recurring-events` | Recurring church service definitions |
| `/songs` | Worship repertoire, audio/lyrics lookups, and event setlists |
| `/demands` | Ministry task tracking, deadlines, and completion toggles |
| `/notifications` | Notification inbox, read state, and Web Push subscriptions |
| `/reports` | Consolidated leadership operational report (`GET /reports`, 12-month history; `403` for `VOLUNTEER`) |

> [!TIP]
> Start the API locally with `make dev APP=api` and open `http://localhost:3333/docs` to inspect exact request schemas, query parameters, and response payloads for every endpoint.
