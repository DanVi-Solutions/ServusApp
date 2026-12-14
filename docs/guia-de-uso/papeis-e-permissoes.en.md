# Roles & Permissions

Servus automatically adapts menus, buttons, and available actions according to each credential's assigned role and linked ministries.

All authorization rules are enforced on the **backend (API)**—the frontend strictly reflects what the server permits.

---

## Role hierarchy

The platform defines **6 hierarchical levels** (5 for church operations and 1 technical role):

| Level | Internal code | UI label | Ministry scope | Description |
| :---: | :------------ | :------- | :------------- | :---------- |
| **1** | `VOLUNTEER` | **Membro Voluntário** (Volunteer) | 1 ministry | Participates in schedules, confirms attendance, checks in, requests swaps, and updates availability. |
| **2** | `SCHEDULER_MANAGER` | **Responsável das Escalas** (Scheduler Manager) | 1 ministry | Everything above + creates, edits, publishes, and fills ministry schedules. |
| **3** | `DEPARTMENT_MANAGER` | **Gerente do Ministério** (Department Manager) | 1 ministry | Everything above + manages participants, credentials, demands, and repertoires in their ministry. |
| **4** | `GENERAL_MANAGER` | **Líder Geral** (General Manager) | 1 to 50 ministries | Oversees multiple ministries, creates recurring events, and coordinates cross-team schedules. |
| **5** | `ADMINISTRATOR` | **Administrador** (Administrator) | Global (unrestricted) | Full church administration: ministries, annual calendar, global reports, global events, and accounts. |
| **6** | `DEVELOPER` | **Desenvolvedor** (Developer) | Global (technical role) | Reserved for technical operations (such as maintenance mode and global session termination). Cannot be assigned via UI. |

<div class="svs-video-card svs-video-card--single">
  <div class="svs-video-player">
    <video controls preload="metadata" playsinline poster="../../../assets/images/preview-agenda.png">
      <source src="../../../assets/videos/Servus%20-%20Tutorial%20do%20Lider%20Geral.mp4" type="video/mp4">
      Your browser does not support HTML5 video playback.
    </video>
  </div>
  <div class="svs-video-body">
    <div class="svs-video-meta">
      <span class="svs-video-tag svs-video-tag--leader">Video tutorial · Leadership (PT-BR audio)</span>
    </div>
    <h3>General Manager Tutorial</h3>
    <p>
      See how a General Manager oversees multiple ministries, creates recurring events,
      coordinates teams, and tracks church schedules.
    </p>
  </div>
</div>

---

## Permissions matrix by module

<div class="svs-legend" aria-label="Permissions matrix legend">
  <div class="svs-legend-item">
    <span class="svs-legend-badge svs-legend-badge--ok">✓</span>
    <span>Allowed for own account or globally</span>
  </div>
  <div class="svs-legend-item">
    <span class="svs-legend-badge svs-legend-badge--none">—</span>
    <span>Not permitted</span>
  </div>
  <div class="svs-legend-item">
    <span class="svs-legend-badge svs-legend-badge--scope">Own ministry(ies)</span>
    <span>Restricted to ministries linked to the account</span>
  </div>
  <div class="svs-legend-item">
    <span class="svs-legend-badge svs-legend-badge--all">All</span>
    <span>Global access across every church ministry</span>
  </div>
</div>

| Action | Volunteer | Scheduler Mgr | Dept Mgr | General Mgr | Administrator |
| :--- | :---: | :---: | :---: | :---: | :---: |
| View &amp; confirm own schedules / check-in | ✓ | ✓ | ✓ | ✓ | ✓ |
| Request, accept, or reject ministry swaps | ✓ | ✓ | ✓ | ✓ | ✓ |
| Manage own availability &amp; absences | ✓ | ✓ | ✓ | ✓ | ✓ |
| Self-sign up on open schedules (`selfSignup`) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Create, edit, publish, and fill schedules | — | Own ministry | Own ministry | Own ministries | All |
| Auto-assign volunteers to schedules | — | Own ministry | Own ministry | Own ministries | All |
| View recurring events | — | ✓ | ✓ | ✓ | ✓ |
| Create/edit ministry recurring events | — | — | — | Own ministries | All |
| Create/promote global recurring events | — | — | — | — | ✓ |
| Register, edit, deactivate, and recover participants | — | — | Lower levels\* | Lower levels\* | All\*\* |
| Approve ministry transfers | — | — | Target ministry | Target ministry | All |
| Create &amp; manage ministries | — | — | — | — | ✓ |
| Create, edit &amp; publish Annual Calendar events | — | — | — | — | ✓ |
| Create ministry demands | Own ministry | Own ministry | Own ministry | Own ministries | All |
| Manage others' demands in ministry | — | — | Own ministry | Own ministries | All |
| Edit service repertoire (song-enabled ministry) | If confirmed\* | If confirmed\* | Own ministry | Own ministries | All |
| View consolidated leadership reports (12-month history) | — | Own ministry | Own ministry | Own ministries | All |
| View &amp; export official check-in QR Code | — | — | — | ✓ | ✓ |
| Rotate/reset official check-in QR Code | — | — | — | — | ✓ |
| Toggle system maintenance mode | — | — | — | — | `DEVELOPER` only |
| End all sessions for every user | — | — | — | — | `DEVELOPER` only |

!!! note "Important scope rules"
    - **Hierarchical management (\*):** a Department Manager or General Manager can only manage credentials of a **strictly lower role** that share at least one ministry with them.
    - **Technical account exception (\*\*):** Administrators can manage any church participant except `DEVELOPER` accounts.
    - **Highest assignable role:** Department Managers assign up to `SCHEDULER_MANAGER`; General Managers up to `GENERAL_MANAGER`; Administrators up to `ADMINISTRATOR` (nobody assigns `DEVELOPER`).
    - **Music repertoire (\*):** in ministries with `hasSongs` enabled, volunteers and scheduler managers who are **confirmed** on a schedule may also edit that service's repertoire.
    - **Scheduling leadership:** Administrators and Developers are never listed for operational scheduling. A `GENERAL_MANAGER` can schedule themselves, and `ADMINISTRATOR` or `DEVELOPER` accounts can also assign a `GENERAL_MANAGER` (respecting availability, absences, and Sunday service).
    - **Operational schedule alerts:** `SCHEDULER_MANAGER` users also receive unconfirmed-presence alerts and volunteer decline notices.
    - **Connected devices &amp; primary phone:** roles from `VOLUNTEER` through `GENERAL_MANAGER` have a **4-device limit** and manage devices solely from their **primary phone**. `ADMINISTRATOR` and `DEVELOPER` accounts have **no device limit** and may manage devices from **any phone** (desktops remain blocked).
    - **Settings (`/settings`):** accessible to `GENERAL_MANAGER`, `ADMINISTRATOR`, and `DEVELOPER`, showing only the sections allowed for each role (check-in QR Code for `GENERAL_MANAGER`+, QR rotation for `ADMINISTRATOR`+, maintenance mode and global session termination only for `DEVELOPER`).
    - **Leadership reports (`/reports`):** display real operational metrics (coverage, confirmation, check-in, declines, swaps, no-shows, and team health) with monthly snapshots retained for **12 months** for `SCHEDULER_MANAGER` and above (`VOLUNTEER` sees only their individual view and receives `403` on the consolidated endpoint).

---

## Ministry transfers

When a volunteer needs to move to a different ministry:

1. Current leadership (or an Administrator) requests a **transfer** on the **Participants** screen.
2. When initiated by an Administrator, the move can apply immediately; when requiring cross-department approval, it is stored as a **pending transfer** (`CredentialDepartment.pending = true`).
3. The target department's manager receives a notification (`TRANSFER_REQUESTED`) and can **approve** or **reject** directly in the dashboard.
4. Both the volunteer and the requester are notified of the decision.

---

## Account deletion & privacy

Any user can **delete their own account** in **My Profile** at any time (in compliance with LGPD):

- The user is automatically removed from all future schedules;
- Ministry leadership is notified so vacated slots can be refilled;
- Active sessions and Web Push subscriptions are revoked and deleted in cascade.
