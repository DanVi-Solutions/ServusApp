# Changelog

Stable version history of **Servus**, compiled from official repository releases.

---

## [1.3.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.2.0...v1.3.0) — 2026-12-14

### Features

#### Leadership Reports
- Reports no longer rely on sample data and now show real metrics per ministry: schedule coverage, confirmations, check-ins, declines, pending swaps, no-shows, and per-participant team health.
- Available to Schedule Coordinators (`SCHEDULER_MANAGER`), Department Managers, General Leaders, and Administrators (`GET /reports`).
- Monthly numbers are preserved as snapshots per ministry for **12 months**, with older months pruned automatically.

#### Multi-Day Events & Sub-Schedules
- Annual Agenda events, recurring service templates, and schedules now support **start and end times**.
- Events can span **multiple days**, such as a Friday–Sunday conference.
- Multi-day schedules can be split into **daily sub-schedules** using the new **Dividir em subescalas por dia** (*"Split into daily sub-schedules"*) toggle, each with its own team.
- When updating the dates of a multi-day schedule, sub-schedules shift automatically and any falling outside the new period are cancelled.
- Schedules with sub-schedules display a dedicated icon on their cards.
- The **Songs** tab groups repertoires by day.

#### Per-Ministry Lead Time
- The Annual Agenda "1 hour before" toggle became a configurable **lead time in minutes per ministry**, defaulting to `60` minutes.
- Redesigned event ministry selector displaying each ministry's lead time with better mobile space efficiency.

#### Recurring Service Templates in Annual Agenda
- When creating an Annual Agenda event, administrators can start from a **recurring service template**: each service time generates a separate event, and the form previews how many events will be created.

#### Attendance & Check-in Deadlines
- Attendance confirmation and check-in remain open until **23:59 of the schedule's last day**. Previously, confirmation was locked as soon as the schedule started.
- While confirmation or check-in remains pending, the schedule stays **pinned at the top of the list** instead of moving to **Previous schedules**.
- On multi-day events covered by a single volunteer, the deadline extends through the end of the event's last day.

### Improvements
- **Standardized drawers:** creation and editing drawers for Annual Events, Participants, Ministries, Recurring Events, and Demands now match the schedule drawer design.
- **Schedules on mobile:** on schedule cards with sub-schedules, the Publish button comes first, followed by the Add sub-schedule button and the sub-schedules list.
- **Check-in notification:** copy now opens by stating that schedule check-in is open followed by the start time.
- Styling refinements on the **Participants** page.

### Fixes
- Legacy Annual Agenda events with multiple times in a single record are separated into one event per time slot while keeping existing schedules.
- Swap requests now respect the schedule's end time.
- Overnight vigils crossing midnight are no longer treated automatically as multi-day events.
- Sub-schedule status renders accurately in the Annual Agenda.
- Fixed PNG export layout for the annual agenda and detail drawer layout for events and services.

### Project
- README updated with v1.2.0 screenshots, animated hero carousel, and bilingual (PT/EN) support for README, Contributing Guide, Code of Conduct, Security Policy, and CLA.
- **Guard Main Branch** workflow updated to allow PRs into `main` from `hotfix/*` branches as well.

---

## [1.2.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.1.0...v1.2.0) — 2026-12-11

### Features

#### QR Code Check-in
- Service-day check-in can now require scanning the church's official printed QR Code using the volunteer's mobile phone camera.
- QR Code check-in is enabled by default on each schedule and can be toggled on or off when creating or editing the schedule.
- Desktop computers are blocked from scanning check-in QR Codes to prevent remote check-ins.
- New **Check-in QR Code** section in **Settings**, accessible to General Leaders, Administrators, and Developers, with export in two formats: **Servus Banner** (print-ready) and **QR Code Only** (for custom artwork).
- Administrators and Developers can reset the official QR Code at any time (with typed confirmation), immediately invalidating the previous poster.

#### Connected Devices & QR Code Login
- Each account is now limited to up to **4 connected devices** at the same time (Administrators and Developers are exempt from the limit).
- New desktop **QR Code login**: scan the code displayed on the login screen using the primary phone, verify the browser, and approve without typing the credential code.
- New **My devices** mobile screen to list connected devices, view last access, rename devices (up to 40 characters), disconnect devices, and manage the **primary phone**.
- When signing in on a new mobile phone, the app offers for the first 10 minutes the option to promote it to primary phone; the primary designation can also be transferred directly in **My devices**.

#### Settings & Sessions
- New **End all sessions** action in **Settings** (restricted to Developers, with typed confirmation), signing all users out of all devices while keeping only the current session.

### Improvements
- **Refreshed UI visual identity:** updated light palette, removal of redundant titles, standardized confirmation dialogs, save buttons with visual feedback and completion animations, improved mobile drawers, and expandable team view inside schedule cards.
- **Annual Agenda:** past events can now also be deleted without sending notifications to volunteers scheduled on past dates.

### Removed
- Removed **Google Calendar** sync integration from the web app, API, database schema, and environment variables.

### Fixes
- Administrators and Developers can now assign the General Leader to schedules in both the API and UI.
- Maintenance mode now takes precedence during request validation and session refresh, preventing misleading "session ended" notices while the system is under maintenance.
- Visual consistency refinements across buttons, confirmation modals, schedules, devices, and settings.

### Privacy
- Privacy Policy and Terms of Use updated to cover local camera usage for check-in (without recording or uploading images), session/device and QR Code login data, official QR Code usage rules, and the removal of Google Calendar.

### Project
- Added GitHub Actions branch protection allowing Pull Requests into `main` only from `develop` (or automated `release-please` PRs), with lint and build workflows fixed for `develop`.

---

## [1.1.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.0.0...v1.1.0) — 2026-12-09

### Features

#### Phone Number
- First access now requests a phone number, which can be updated in **My profile**.
- Usage disclosure: platform features such as upcoming WhatsApp notifications.
- The phone number is visible only to its owner; Administrators and Developers do not provide a phone number.

#### Schedules
- A volunteer can no longer be assigned to two schedules (across any ministry) starting less than **1h40** apart.
- Automatic distribution skips volunteers already scheduled near that time.
- In manual selection, volunteers already scheduled at that time appear at the bottom, locked with the notice *"Já foi escalado no horário"* ("Already scheduled at this time").
- When a schedule's time changes, anyone who enters into conflict with another schedule is removed from it and notified.
- Substitute selection reuses the same assignment cards showing each volunteer's availability.

#### Notifications
- New **"Check-in open"** (*"Check-in liberado"*) notification sent when check-in opens **10 minutes before** the schedule starts.
- **"Presence not confirmed"** and **"Schedule needs another person"** now also notify the ministry's **Schedule Coordinator**.

### Fixes
- Toggling the 1-hour lead time in the Annual Agenda now notifies scheduled volunteers of the updated time and requests presence confirmation again.
- The substitute list no longer displays users who have not yet completed first access (`PENDING`), as they could not be nominated.
- Notification copy adjusted to remove gendered wording.

### Privacy
- Privacy Policy and Terms of Use updated with phone number collection.

---

## 1.0.0 — 2026-12-08

First stable release of **Servus**, the web platform (PWA) for churches to organize schedules, annual agendas, and ministries.

### Access & Accounts
- Passwordless login using an individual credential code issued by leadership (`SVS-...`).
- First-access onboarding and access recovery flows with temporary codes.
- Role hierarchy with dedicated permissions: Administrator, General Leader, Ministry Manager, Schedule Coordinator, and Volunteer Member.
- Self-service account deletion at any time, automatically removing future schedule assignments and notifying leadership.

### Schedules & Substitutions
- Monthly schedules with draft and published states.
- Manual assignment, automatic distribution respecting availability/service/absences, and volunteer self-signup for open slots.
- Presence confirmation and service-day check-in.
- Swap requests with nominee selection from within the ministry.
- Share-ready PNG schedule export.

### Annual Agenda & Recurring Events
- Public Annual Agenda page (`/agenda-anual`) accessible without login.
- Recurring events and automatic schedule generation for participating ministries.
- Real-time status indicators for completed, live, and upcoming events.

### Availability
- Weekly schedule grid by shift (morning, afternoon, and evening).
- Selection of the Sunday service attended by the volunteer (with conflict protection).
- Absence and travel registration with automatic conflict alerts.

### Songs & Demands
- Per-service repertoire with track search (Deezer), 30s audio previews, musical key, BPM, and lyrics (LRCLIB), also accessible from the agenda at service time.
- Internal ministry demands with deadlines, multiple assignees, and filters.

### Notifications, Integrations & App
- In-app notification center (including urgent alerts) and device notifications via Web Push.
- Optional schedule sync with Google Calendar.
- Ministry management, participant management, and participation reports.
- Installable mobile web app (PWA), light/dark themes, responsive layout, and loading skeletons.
- Privacy Policy and Terms of Use aligned with LGPD.

### Project
- Source code published under the **PolyForm Noncommercial 1.0.0** license.
- Contributing guide, Code of Conduct, Security Policy, and CLA.
- Lint and build pipelines on GitHub Actions and automated releases with `release-please`.
