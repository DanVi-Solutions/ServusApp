# External Integrations

Servus works completely without paid third-party services. Alongside the automatic music catalog integration, you can enable native device notifications via **Web Push (VAPID)**.

---

## 1. Device notifications (Web Push / VAPID)

Push delivery uses the open **Web Push (VAPID)** standard directly through the `web-push` library in the API—no Firebase or paid push service needed.

### Step 1: Generate the VAPID key pair

In the repository root, run:

```sh
make push-keys
```

The command prints a ready-to-copy pair:

```env
VAPID_PUBLIC_KEY="B..."
VAPID_PRIVATE_KEY="..."
```

### Step 2: Configure `apps/api/.env`

Paste both keys and set `VAPID_SUBJECT` (technical contact email or HTTPS URL):

```env
VAPID_PUBLIC_KEY="your-public-key"
VAPID_PRIVATE_KEY="your-private-key"
VAPID_SUBJECT="mailto:support@yourchurch.org"
```

### Step 3: Restart the API and test

1. Restart the `api` service (verify the disabled-push startup warning is gone).
2. In the app (served over **HTTPS** or `localhost`), open **My Profile → Device notifications**, enable it, and click **Send test notification**.

!!! warning "Be careful rotating VAPID keys"
    Changing `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` invalidates all existing user push subscriptions. Generate once for production and back them up safely.

---

## 2. Music catalog and lyrics

The **Songs** module integrations work out of the box with no API keys:

- **Track search & 30s audio preview:** public **Deezer** API;
- **Lyrics:** public **LRCLIB** API;
- **BPM & key suggestions:** integrated lookup via **Deezer / ReccoBeats**.

All requests to external services pass through the backend (`apps/api`) with a **dedicated rate limit** (`120 req / 15 min`), protecting your instance and avoiding browser CORS issues.
