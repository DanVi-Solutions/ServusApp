# Schedules & Swaps

The **Schedules** module is the heart of Servus. It connects every volunteer's weekly routine to church services and events—from initial draft through on-site check-in.

![Monthly schedule in Servus](../assets/images/preview-schedules.png)

---

## Schedule window & cycles

To keep operations organized and prevent schedules from being created too far ahead (or altered in the past), Servus operates on **cycle windows**:

- **Next cycle release:** happens automatically **14 days before the end of the month** (using the configured `APP_TIME_ZONE`).
- **Window span:** allows creating and editing schedules from today through the **first Sunday two months ahead**.
- **Automatic notice:** when a new cycle opens, scheduler and department managers are notified automatically (`SCHEDULE_CYCLE_OPENED`).
- **Automatic cleanup:** schedules from past closed cycles are periodically purged by a background job.

---

## Draft vs. Published

Every schedule starts as a **draft** (`published: false`) or can be published right away:

- **Draft:** visible only to those who manage schedules in that ministry (`SCHEDULER_MANAGER`, `DEPARTMENT_MANAGER`, `GENERAL_MANAGER`, `ADMINISTRATOR`). Ideal for testing assignments without triggering premature alerts.
- **Published (`published: true`):** visible to all ministry members and notifies assigned volunteers (`SCHEDULE_ASSIGNED`).

---

## Schedule times, multi-day events, and sub-schedules

Every schedule now includes **start and end times** (`scheduleAt` and `endsAt`) and can span **multiple days** (such as a Friday–Sunday conference):

- **Daily sub-schedules:** on multi-day schedules, enabling **Split into daily sub-schedules** (*"Dividir em subescalas por dia"*) automatically creates **daily sub-schedules**, each with its own assigned team (avoiding forcing one team to cover every day).
- **Date tracking:** when leadership shifts the parent schedule dates, sub-schedules shift alongside them, and any falling outside the new range are cancelled.
- **Visual badge and mobile layout:** schedule cards with sub-schedules display a dedicated **multi-schedule icon**; on mobile, the **Publish** button comes first, followed by the add sub-schedule button and the sub-schedules list.
- **Overnight vigils:** services crossing midnight (e.g., `22:00` to `02:00`) honor their actual end time without automatically turning into multi-day events.

---

## Three ways to fill a schedule

### 1. Manual selection
When editing a schedule, managers see ministry members sorted with clear indicators for **availability**, **Sunday service conflict**, **registered absence**, or **schedule overlap** with another schedule. Anyone already assigned at a conflicting time appears last, disabled with the warning **"Already scheduled at this time"**.

- **Scheduling a General Manager:** in addition to self-scheduling, `ADMINISTRATOR` and `DEVELOPER` accounts can also assign a `GENERAL_MANAGER` (respecting their availability, absences, and Sunday service). `ADMINISTRATOR` and `DEVELOPER` accounts themselves are never scheduled.
- **Expandable team view:** on schedule cards, the assigned team can be expanded smoothly to inspect member avatars, individual confirmation statuses, and quick replacement actions.

### 2. Automatic assignment (`auto-assign`)
Leadership can open **Auto-assign** to fill multiple schedules at once. The algorithm respects:

- each volunteer's weekly shift availability;
- registered absence/travel periods;
- each volunteer's preferred Sunday service (avoiding conflicts during the service or the preceding hour);
- the **1h40** minimum gap rule, skipping anyone already scheduled nearby (in any ministry);
- fair workload balance across ministry members.

### 3. Self-signup (`selfSignup`)
When a schedule is marked **open for self-signup** with a headcount (`volunteersNeeded`):

- ministry members receive a notification (`SELF_SIGNUP_OPENED`);
- the schedule appears in the **open slots** list;
- any eligible volunteer (without a 1h40 conflict) can sign up or withdraw with one click until slots are filled.

### Schedule overlap rule (minimum 1h40 gap)

To prevent a volunteer from being double-booked (even across different ministries overseen by a General Manager), the same person **cannot** be assigned to two schedules starting less than **1h40 (100 minutes)** apart:

- **Manual selection, auto-assign, self-signup, and swaps:** the server rejects overlapping assignments with `409 Conflict`.
- **Rescheduling a service time:** if a schedule's time changes and an assigned volunteer now conflicts with another schedule, they are **automatically removed** from the modified schedule and notified so leadership can reassign the slot.

---

## Attendance confirmation, decline, and check-in

Once a schedule is published, each assigned volunteer has three primary actions:

| Action | When to use | Effect |
| :----- | :---------- | :----- |
| **Confirm attendance** | Upon receiving the schedule or until **23:59 of the last day** | Sets `confirmedAt` (no longer locked once the schedule starts). In song-enabled ministries, unlocks repertoire editing for that service. |
| **Decline** | When unable to serve and without an immediate substitute | Sets status to `DECLINED`, alerts leadership—including `SCHEDULER_MANAGER`—(`ASSIGNMENT_DECLINED`), and opens quick replacement. |
| **Check in** | From **10 minutes before** start time until **23:59 of the last day** | Sets `checkedInAt` (requiring the official church QR Code scan when `requireCheckInQr` is enabled), feeding attendance tracking and reports. |

!!! info "Deadlines, list ordering, and automatic alerts"
    - **Pending items stay at the top:** while confirmation or check-in remains pending (until `23:59` of the schedule's last day—including single-volunteer multi-day events), the schedule stays **pinned at the top of the list** instead of moving to **Previous schedules**. Schedules ending right at `00:00` close at `23:59` on the same day.
    - **24 hours before the schedule:** every assigned volunteer receives an automatic reminder (`SCHEDULE_REMINDER`).
    - **10 minutes before start:** when check-in opens, those who haven't checked in yet receive a notification stating that schedule check-in is open followed by the start time (`CHECK_IN_REMINDER`).
    - **At schedule start:** if anyone still hasn't confirmed, ministry leadership and the `SCHEDULER_MANAGER` receive an alert (`PRESENCE_NOT_CONFIRMED`).

### QR Code Check-in

To ensure attendance is confirmed physically at the church, check-in uses a **church-wide official QR Code**:

1. **Per-schedule toggle (`requireCheckInQr`):** when creating or editing a schedule, **Require QR Code on check-in** is enabled by default (`true`). Leadership can turn it off for specific schedules where on-site scanning doesn't apply.
2. **Volunteer flow:**
   - Confirm attendance or reply until **23:59 of the schedule's last day** and, starting **10 minutes before** the service until that same deadline, tap **Check in** on your **mobile phone**.
   - When QR Code check-in is required, tap **Continue**, grant camera permission, and scan the official church poster.
   - Once verified, Servus records check-in and plays a confirmation animation.
3. **Desktop blocked:** desktop computers and laptops cannot perform QR Code check-in, preventing remote check-ins.

!!! info "Camera privacy"
    Scanning runs entirely locally on your phone: the app extracts only the decoded string, **never records photos or video**, and **never uploads camera frames**. The camera turns on only after you tap **Continue** and grant permission, and turns off immediately when finished or closed.

#### Managing and printing the official poster (Leadership)

The check-in QR Code is shared across all ministries and schedules until rotated. Under **Avatar Menu → Settings → QR Code de check-in**:

- **`GENERAL_MANAGER`, `ADMINISTRATOR`, and `DEVELOPER`** can view the current code and export two print-ready PNG files:
  - **Servus Banner** (`servus-banner-check-in.png`): full `1240 × 1754 px` branded poster ready to print and display at church.
  - **QR Code Only** (`servus-qrcode-check-in-puro.png`): high-resolution `1024 × 1024 px` code on white background for custom church artwork.
- **`ADMINISTRATOR` and `DEVELOPER`** can click **Redefinir QR Code** (typing `REDEFINIR` to confirm), immediately invalidating the previous poster if it was photographed or leaked outside church.

---

## Volunteer swap requests

If something comes up after being scheduled, volunteers don't need to message church chat groups:

```mermaid
sequenceDiagram
    actor V as Assigned Volunteer
    participant S as Servus
    actor C as Teammate Substitute

    V->>S: Requests swap nominating a ministry teammate
    S-->>C: Sends notification (CHANGE_REQUEST_RECEIVED)
    alt Teammate accepts
        C->>S: Accepts replacement
        S->>S: Updates the schedule
        S-->>V: Notifies swap completed (CHANGE_REQUEST_ACCEPTED)
    else Teammate declines
        C->>S: Declines replacement
        S-->>V: Notifies decline (CHANGE_REQUEST_REJECTED)
    end
```

- The volunteer can also **cancel** a pending swap request before the teammate responds (`CHANGE_REQUEST_CANCELLED`).
- Swap requests respect the schedule's **end time** (`endsAt`).
- The substitute list reuses the same availability cards (blocking anyone with a 1h40 overlap).
- Participants who haven't completed onboarding (`PENDING`) do not appear as substitute candidates.

---

## Exporting the schedule as PNG

Leadership can generate a **share-ready PNG image** of the monthly schedule straight in the browser (ideal for church announcement channels or notice boards), styled with the Servus brand.

---

## Participation reports

The **Reports** screen (`/reports`) provides clear metrics tailored to the viewer's role:

![Participation reports screen in Servus](../assets/images/preview-reports.png)

- **Individual view (all participants):** shows **confirmation rate**, configured **weekly availability**, total **schedules in the cycle**, **Schedules by month** chart, and **Weekly shifts** breakdown (morning, afternoon, evening).
- **Leadership view (`SCHEDULER_MANAGER`, `DEPARTMENT_MANAGER`, `GENERAL_MANAGER`, and `ADMINISTRATOR`):** replaces sample data with real ministry indicators—**schedule coverage**, **confirmations**, **completed check-ins**, **declines**, **pending swaps**, **no-shows**, availability bottlenecks, team load balance, and per-participant health.
- **12-month monthly history:** consolidated ministry metrics are saved as monthly snapshots for **12 months** (captured before automatic cycle cleanup), with older months automatically pruned.
