# Environment Variables

Servus splits environment configuration across **three files** (all ignored by Git—never commit real `.env` files).

---

## 1. Project root (`.env`)

Used by `docker-compose.yml` to initialize the local PostgreSQL container (`db`) and assemble the internal database URL for the containerized API.

| Variable | Required | Example | Description |
| :------- | :------: | :------ | :---------- |
| `POSTGRES_USER` | Yes | `servus` | PostgreSQL username inside the Docker container. |
| `POSTGRES_PASSWORD` | Yes | `strong-password` | PostgreSQL user password. |
| `POSTGRES_DB` | Yes | `servus_db` | Database name created inside the container. |

---

## 2. API (`apps/api/.env`)

All variables below are validated at startup by a **Zod** schema in `apps/api/src/config/env.js`. If any required variable is missing or invalid, the API exits immediately listing what needs fixing.

### Database and server

| Variable | Required | Default | Description |
| :------- | :------: | :------ | :---------- |
| `DATABASE_URL` | **Yes** | — | PostgreSQL connection string used at runtime (supports poolers such as Supabase Pooler). |
| `DIRECT_URL` | For migrations | — | Direct PostgreSQL connection string used by Prisma CLI during migrations (`prisma.config.js`). |
| `NODE_ENV` | No | `development` | Runtime environment: `development`, `test`, or `production`. |
| `PORT` | No | `3333` | HTTP port the API listens on. |
| `CORS_ORIGIN` | No | `http://localhost:3000` | Comma-separated allowed CORS origins (e.g., `https://app.church.org,https://www.church.org`). |
| `APP_TIME_ZONE` | No | `America/Sao_Paulo` | Valid IANA time zone used for cycle boundaries, reminders, and calendar slots. |
| `DOCS_ENABLED` | No | `true` in dev / `false` in prod | Enables Swagger UI at `/docs`. **Keep disabled in production.** |
| `TRUST_PROXY` | No | `0` | Number of trusted reverse proxies in front of the API. **Set to `1` in production** behind Nginx, Caddy, Render, or Cloudflare so rate limiting uses the real client IP. |

### Security and cryptography

| Variable | Required | Requirement | Description |
| :------- | :------: | :---------- | :---------- |
| `JWT_SECRET` | **Yes** | Minimum 32 characters | HMAC HS256 secret for signing access tokens (`15m`) and activation tokens (`30m`). |
| `CREDENTIAL_NUMBER_SECRET` | **Yes** | Minimum 32 characters | Secret used to hash (`HMAC-SHA256`) and encrypt temporary credential codes, and to derive the key for hashing (`HMAC-SHA256`) and encrypting (`AES-256-GCM`) the **official check-in QR Code**. |

!!! tip "Generating strong secrets"
    Generate distinct random keys for each secret using OpenSSL:
    ```sh
    openssl rand -base64 48
    ```

### Initial seed (optional)

| Variable | Required | Default | Description |
| :------- | :------: | :------ | :---------- |
| `SEED_ADMIN_NAME` | No | `Administrador` | Display name for the initial Administrator credential created by `make db-seed`. |
| `SEED_DEVELOPER_NAME` | No | `Desenvolvedor` | Display name for the initial Developer credential created by `make db-seed`. |

### Web Push notifications (optional)

If left unset, the API runs normally with Web Push disabled (logging a startup warning).

| Variable | Required | Example | Description |
| :------- | :------: | :------ | :---------- |
| `VAPID_PUBLIC_KEY` | Optional | `BEl6...` | Public VAPID key generated via `make push-keys`. |
| `VAPID_PRIVATE_KEY` | Optional | `x9K2...` | Private VAPID key (keep secret). |
| `VAPID_SUBJECT` | Optional | `mailto:contact@church.org` | Administrator contact URI; must start with `mailto:` or `https://`. |

---

## 3. Frontend (`apps/web/.env`)

| Variable | Required | Example | Description |
| :------- | :------: | :------ | :---------- |
| `NEXT_PUBLIC_API_HOST` | **Yes** | `https://api.church.org` | Public API URL called by users' browsers (no trailing slash). |
