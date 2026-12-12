# Annual Calendar & Recurring Events

Servus connects the church's yearly calendar directly to ministry schedules, eliminating duplicate work and keeping the whole church informed about upcoming events.

![Public annual calendar in Servus](../assets/images/preview-agenda.png)

---

## Public annual calendar

The annual calendar lives at **`/agenda-anual`**, **requiring no login**. Any church member or visitor can check:

- published events in the current cycle;
- dates, times (including events with multiple times on the same day), location, and description;
- real-time badges for **past**, **happening now**, and **upcoming** events;
- direct access to the **service repertoire** during the event window (when songs are registered).

### Annual calendar cycles

- Each cycle runs from **January 1** through the **first Sunday of January of the following year**.
- The next year unlocks automatically **14 days before the end of November** (November 17), giving administrators ample time to plan ahead.
- Events from closed prior cycles are automatically cleaned up by a background job.

---

## How the Calendar generates schedules automatically

When creating or editing an event in the **Annual Calendar** (`ADMINISTRATOR` role):

1. Set **name**, **date**, **times** (`times`, e.g., `08:15`, `10:30`, `18:00`), **location**, and **description**.
2. Select which **ministries** participate in the event.
3. Optionally enable **Advance schedules by 1 hour** (`advanceSchedulesByOneHour`)—very useful when teams must arrive 1 hour before doors open (e.g., audio, media, or welcoming). Toggling this option on an event that already has generated schedules notifies assigned volunteers of the updated time and asks them to confirm attendance again.
4. Publish the event (`published: true`).

Once an event date enters the **editable schedule window**, Servus's background job (`startAgendaJobs`, running every 5 minutes) automatically creates draft schedules for each linked ministry and configured time slot—without duplicating already-synced slots (`syncedSlots`).

### Deleting calendar events

Administrators can delete Annual Calendar events (including events that have **already taken place**):

- **Upcoming events:** deletes the event and its generated schedules, notifying only volunteers assigned to future dates.
- **Past events:** deletes the record and its schedules without sending any notifications.

---

## Recurring events

Beyond one-off Annual Calendar events, churches hold weekly services and rehearsals (such as Sunday Services, Midweek Services, or Band Rehearsals).

On the **Recurring Events** screen, leadership defines templates containing:

- **Name and description**;
- **Day of week** (`weekday`);
- **Times** (`times`, supporting multiple services on the same day);
- **Scope:**
  - **Per ministry:** created by `GENERAL_MANAGER` or `ADMINISTRATOR` for specific ministries.
  - **Global (`isGlobal: true`):** created or promoted by `ADMINISTRATOR` for all ministries.

### Applying a recurring event

Clicking **Apply recurring event** (`POST /recurring-events/:id/apply`):

- automatically generates every occurrence within the **open schedule window**;
- thanks to the unique constraint `(recurringEventId, departmentId, scheduleAt)`, re-applying is idempotent and **never duplicates** existing schedules.

!!! tip "Promoting to all ministries"
    An Administrator can promote a ministry recurring event to **global** anytime, making it available across the entire church.
