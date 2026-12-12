# Production Operations

This guide gathers essential recommendations for keeping a self-hosted Servus instance secure, fast, and reliable in production.

---

## Pre-launch checklist

- [x] **HTTPS enabled** for both frontend (`web`) and API (`api`)—required to install the PWA, deliver Web Push, and unlock **mobile camera access** (QR Code check-in and desktop QR login).
- [x] **Unique, strong secrets** (`>= 32 characters`) for `JWT_SECRET` and `CREDENTIAL_NUMBER_SECRET`.
- [x] **`CORS_ORIGIN` restricted** exclusively to your official frontend domain(s) (e.g., `https://app.yourchurch.org`).
- [x] **`TRUST_PROXY=1`** (or the actual number of reverse proxies in front of the API) so rate limiting sees each client's real IP.
- [x] **`DOCS_ENABLED=false`** (already the default when `NODE_ENV=production`) to keep Swagger `/docs` private.
- [x] **`APP_TIME_ZONE`** set to your church's actual time zone (e.g., `America/Sao_Paulo`).
- [x] **Periodic PostgreSQL backups** configured.

---

## Reverse proxy and HTTPS

The most common VPS/cloud setup places **Caddy** or **Nginx** in front of the `web` (`:3000`) and `api` (`:3333`) containers to handle TLS certificates (Let's Encrypt) automatically:

=== "Caddy (Caddyfile)"

    ```caddy
    app.yourchurch.org {
        reverse_proxy localhost:3000
    }

    api.yourchurch.org {
        reverse_proxy localhost:3333
    }
    ```

=== "Nginx"

    ```nginx
    server {
        listen 443 ssl http2;
        server_name api.yourchurch.org;

        location / {
            proxy_pass http://127.0.0.1:3333;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
    }
    ```

!!! warning "Don't forget `TRUST_PROXY`"
    If `TRUST_PROXY=0` behind Nginx/Caddy/Render/Cloudflare, every user appears to originate from the proxy's IP—and global rate limits can lock out the entire church at once. The API logs a warning if it detects `NODE_ENV=production` with `TRUST_PROXY=0`.

!!! note "Security headers (`Permissions-Policy`)"
    The frontend (`apps/web/next.config.mjs`) sends `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()` so QR Code camera scanning works strictly on the same origin. If your reverse proxy or CDN overrides HTTP headers, preserve `camera=(self)`.

---

## PostgreSQL backup & restore

### Create a backup (using the `servus-db` container)

```sh
docker exec -t servus-db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists > backup-servus-$(date +%F).sql
```

### Restore a backup

```sh
cat backup-servus-2026-12-08.sql | docker exec -i servus-db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

*(If using managed PostgreSQL such as Supabase, Neon, or RDS, combine provider snapshots with periodic `pg_dump` exports.)*

---

## Upgrading versions

To upgrade an instance safely:

1. **Back up the database** before running new migrations.
2. Optionally enable **Maintenance Mode** (see below) if the upgrade involves major schema changes.
3. Pull the new version from `main` (or a release tag):
   ```sh
   git pull origin main
   ```
4. Deploy Prisma production migrations:
   ```sh
   npm run db:deploy
   ```
5. Rebuild and restart the containers:
   ```sh
   make up
   ```
6. Disable Maintenance Mode (if enabled) and verify `GET /health`.

---

## Maintenance mode

Servus features a **Maintenance Mode** persisted in `system_config` (`maintenanceMode`) and controlled exclusively by the **`DEVELOPER`** account (in `/settings` or via `PATCH /system/config`).

While Maintenance Mode is active:

- the API checks maintenance mode with precedence during authentication and token refresh (`POST /auth/refresh`), returning `503 Service Unavailable` with code `MAINTENANCE_MODE` for non-developers even before checking closed or inactive sessions;
- the frontend automatically displays the maintenance screen and blocks operations for non-developers;
- only the `DEVELOPER` account can sign in to validate the instance and turn maintenance mode off when ready.

---

## Global session termination

For critical maintenance, security incidents, or full access resets, the `DEVELOPER` account has the **End all sessions** action in `/settings` (or `POST /system/sessions/end-all`):

- requires typed confirmation in the UI (`ENCERRAR TODAS AS SESSÕES`);
- immediately ends all open sessions across **every account and every device** (including administrators, other developers, and idle devices), keeping only the caller's session active;
- everyone must sign in again with their credential code (or via QR Code after re-linking their primary phone).

---

## Official check-in QR Code management

The QR Code used by volunteers for on-site check-in is church-wide and stored in `system_config` (`HMAC-SHA256` hash + `AES-256-GCM` ciphertext):

- generated automatically during initial seed or on first `GET /system/check-in-qr` call;
- viewable and exportable in `/settings` (as the **Servus Banner** poster or raw **QR Code Only** PNG) by `GENERAL_MANAGER`, `ADMINISTRATOR`, and `DEVELOPER`;
- rotatable at any time by `ADMINISTRATOR` or `DEVELOPER` (requiring typed confirmation `REDEFINIR` in the UI or `POST /system/check-in-qr/rotate`), immediately invalidating any previously printed poster if leaked.
