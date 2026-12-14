# Notifications

So nobody misses a schedule or overlooks a swap request, Servus combines **in-app notifications** with **Web Push notifications on mobile and desktop**.

---

## Notification center

Every relevant action generates alerts in the Servus notification center (written with gender-neutral phrasing), complete with unread counter, an **urgent alerts** panel, and deep links to the relevant screen.

!!! info "About WhatsApp notifications"
    The phone number collected during first access (and editable in **My Profile**) prepares your account to also receive platform notifications via **WhatsApp** in future releases. For privacy, your phone number is visible only to you.

### Main notified events

| Category | Events |
| :------- | :----- |
| **Schedules** | Assigned to an event, removed from a schedule (including due to a schedule overlap), schedule updated/cancelled, 24h reminder, check-in open notice (10 minutes before start, stating check-in is open followed by the start time), self-signup slots opened, new monthly cycle opened, volunteer decline, and unconfirmed attendance at schedule start (both also alert `SCHEDULER_MANAGER`). |
| **Swaps** | Swap request received, accepted, declined, or cancelled. |
| **Availability** | Conflict detected with registered absence and monthly update reminder (7 days before month-end). |
| **Demands** | Demand assigned, unassigned, updated, completed, reopened, or deleted. |
| **Account & ministry** | Ministry transfer requested or rejected, ministry change, and role change. |

### Automatic retention

To keep the inbox tidy, a background cleanup job automatically removes:

- notifications **read** more than **15 days** ago;
- notifications tied to a schedule that ended more than **24 hours** ago;
- any notification older than **60 days**.

---

## Device notifications (Web Push)

Even when the browser is closed, Servus can deliver alerts straight to your phone or desktop notification tray.

### How to enable

1. Open **My Profile** in Servus.
2. Under **Device notifications**, click **Enable on this device**.
3. Approve the browser's notification permission prompt.
4. Optionally click **Send test notification** to verify alerts arrive properly.

!!! note "Requirements for Web Push"
    - The instance must run over **HTTPS** (in local development, `localhost` is also allowed).
    - On **iPhone / iPad**, you must add Servus to the **Home Screen** from Safari before enabling notifications.
    - Subscriptions are bound to the active session: signing out or disconnecting the device in **[My Devices](dispositivos-e-acesso.md)** automatically stops push delivery to that device.
