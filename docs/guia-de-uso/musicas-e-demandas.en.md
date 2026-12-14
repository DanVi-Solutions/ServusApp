# Songs & Demands

Church ministries have different needs. Each ministry (`Department`) can independently enable two optional modules in its settings:

- **`hasSongs` (Songs):** enables the worship repertoire attached to each service schedule.
- **`hasDemands` (Demands):** enables the ministry's internal task board.

---

## Worship repertoire (Songs)

Built for worship, audio, and projection/media teams, the **Songs** module keeps every service's setlist in one place.

![Service repertoire in Servus](../assets/images/preview-songs.png)

### What you can do

- **Integrated catalog search:** search songs by title or artist directly in the **Deezer** catalog, automatically pulling title, artist, album, cover art, and duration.
- **30-second audio preview:** listen to a track snippet inside the app to confirm the exact arrangement.
- **Key & BPM suggestions:** automatically fetch **musical key** (`musicalKey`) and **BPM** suggestions (via Deezer / ReccoBeats) and fine-tune them for your church's arrangement.
- **Integrated lyrics:** automatically load lyrics via **LRCLIB** or edit them manually.
- **Per-song notes:** add quick stage instructions (e.g., *"modulate up half step on final chorus"*, *"piano-only intro"*).
- **Grouped by day:** the **Songs** tab groups service repertoires by date, making multi-day events and multi-service weekends easy to browse.
- **Ordering & setlist copy:** reorder the service flow or **copy an entire setlist** from a previous schedule to save time.

### Who can edit the repertoire

| Role | Repertoire permission |
| :--- | :-------------------- |
| **Administrator** | Edits the repertoire of any ministry with `hasSongs`. |
| **General Manager / Department Manager** | Edits the repertoire of any schedule in their `hasSongs` ministries. |
| **Scheduler Manager / Volunteer** | May edit the repertoire of schedules where they are **assigned and have confirmed attendance** (without pending swap or decline). |

---

## Demands (Ministry tasks)

Not all ministry work happens during Sunday services—there are graphics to design, gear to maintain, supplies to order, or visits to organize. The **Demands** module covers these internal tasks.

![Ministry demands board in Servus](../assets/images/preview-demands.png)

### How it works

- **Creation:** any member linked to a ministry with `hasDemands` enabled (or an Administrator) can create demands in that ministry.
- **Fields:** title, detailed description, optional due date (`dueAt`), status (`Em progresso` / In progress or `Finalizado` / Completed), and **multiple assignees** (`DemandAssignee`).
- **Quick filters & search:** toggle between **Todas** (All), **Em progresso** (In progress), and **Finalizadas** (Completed), or search by title or assignee.
- **Automatic notifications:** assignees are notified when assigned (`DEMAND_ASSIGNED`), unassigned (`DEMAND_UNASSIGNED`), updated (`DEMAND_UPDATED`), completed (`DEMAND_COMPLETED`), reopened (`DEMAND_REOPENED`), or deleted (`DEMAND_DELETED`).
- **Editing & completion permissions:**
  - `DEPARTMENT_MANAGER`, `GENERAL_MANAGER`, and `ADMINISTRATOR` can manage any demand in the ministry;
  - the creator or any assigned member can also edit and update status (subject to assignee rules).
- **Automatic cleanup:** demands completed for more than **15 days** are automatically purged in the background to keep the board clean and focused.
