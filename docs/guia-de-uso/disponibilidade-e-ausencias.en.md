# Availability & Absences

One of Servus's core pillars is **respecting each volunteer's routine**. Instead of finding out at the last minute that someone works evening shifts or is traveling over a holiday, every member keeps their own availability updated—and Servus uses that data during both manual and automatic scheduling.

![My availability in Servus](../assets/images/preview-availability.png)

---

## 1. Weekly shift routine

On the **Availability** screen, mark which days and shifts you can serve:

- **Days:** Sunday through Saturday (`SUNDAY` to `SATURDAY`).
- **Shifts:** **Morning**, **Afternoon**, and **Evening**.

Whenever leadership builds or auto-assigns schedules, Servus matches the service date and time against your weekly grid to suggest only those truly available in that shift.

---

## 2. Preferred Sunday service

Serving in church shouldn't keep volunteers from attending worship as members. You can select which **Sunday service** you normally attend:

| Option | Service hours | Protected conflict window |
| :----- | :------------ | :------------------------ |
| **Sunday 08:15** (`SUNDAY_0815`) | 08:15 – 10:00 | 07:15 – 10:00 |
| **Sunday 10:30** (`SUNDAY_1030`) | 10:30 – 12:00 | 09:30 – 12:00 |
| **Sunday 18:00** (`SUNDAY_1800`) | 18:00 – 20:00 | 17:00 – 20:00 |

!!! tip "Automatic 1-hour buffer"
    Servus flags a conflict for any schedule starting between **60 minutes before the start** and the **end** of your preferred service, ensuring you have time to arrive and participate peacefully.

---

## 3. Absence periods (Unavailability)

Traveling, taking an exam, or have a family commitment on a specific date? Register an **absence** with:

- **Start** (`startAt`);
- **End** (`endAt`);
- **Reason** (optional, visible to ministry leadership).

### Automatic conflict detection

If you register an absence on a date where **you are already scheduled**:

1. Servus detects the conflict automatically;
2. Ministry leadership receives a conflict notification (`UNAVAILABILITY_CONFLICT`) so they can adjust the schedule early;
3. The assignment still requires a swap or decline until resolved.

---

## Automatic monthly reminder

To keep weekly availability from going stale month to month, Servus sends an **automatic reminder** (`AVAILABILITY_UPDATE_REMINDER`) **7 days before the end of each month** (starting at 09:00 in the church time zone), inviting volunteers to review shifts and absences before next month's schedules open.
