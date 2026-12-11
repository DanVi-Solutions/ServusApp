# Docker Compose Setup

Servus is packaged to run in Docker containers with PostgreSQL 16, the REST API (`servus-api`), and the PWA frontend (`servus-web`), managed conveniently through the root `Makefile`.

---

## Prerequisites

- **Docker** and **Docker Compose** (`docker compose` plugin);
- **Make**;
- **Node.js `>= 24.21`** and **npm `>= 11.19`** (when running `make setup` or migrations outside containers).

---

## Step-by-step instance setup

### 1. Clone the repository and prepare environment files

```sh
git clone https://github.com/DanVi-Solutions/ServusApp.git
cd ServusApp
make setup
```

`make setup` installs workspace dependencies, generates the Prisma Client, and creates the three environment files (if they don't already exist):

- `.env` (PostgreSQL container credentials);
- `apps/api/.env` (API configuration, secrets, and integrations);
- `apps/web/.env` (public API URL consumed by the frontend).

Fill in the variables following the [Environment Variables reference](variaveis-de-ambiente.md).

!!! warning "Important note on `NEXT_PUBLIC_API_HOST`"
    `NEXT_PUBLIC_API_HOST` from `apps/web/.env` is baked into the Next.js bundle **during Docker image build** (as a `build arg` in `docker-compose.yml`). Whenever you change it, rebuild the `web` container with `make up APP=web`.

---

### 2. Start the database and apply migrations + initial seed

```sh
make db-up        # starts only the PostgreSQL container (port 5432)
make db-migrate   # applies Prisma migrations (or `npm run db:deploy` in production)
make db-seed      # creates initial Developer and Administrator accounts
```

When running `make db-seed`, the terminal prints the **initial credential codes** (`DEV-...` and `SVS-...`). **Store both securely**, as they are required for first login.

!!! tip "Customizing initial seed names"
    You can set `SEED_ADMIN_NAME` and `SEED_DEVELOPER_NAME` in `apps/api/.env` before running `make db-seed` to prefill the initial names.

---

### 3. Start the full production stack (containers)

```sh
make up
```

This builds the images and starts the three services defined in `docker-compose.yml` (which pins `name: servus` for consistent project, network, and volume names regardless of local folder name):

| Container | Service | Default port | Purpose |
| :-------- | :------ | :----------: | :------ |
| `servus-db` | `db` (`postgres:16-alpine`) | `5432` | PostgreSQL database with persistent volume `db_data`. |
| `servus-api` | `api` | `3333` | Express 5 + Prisma 7 REST API + background jobs. |
| `servus-web` | `web` | `3000` | Next.js 16 PWA web application. |

---

## Useful `Makefile` commands

All lifecycle commands accept the optional parameter `APP=web` or `APP=api`:

```sh
make ps              # inspect container status
make logs            # tail logs from all services
make logs APP=api    # tail API logs only
make restart APP=api # restart API only
make up APP=web      # rebuild and restart frontend only
make down            # stop containers (preserves db_data volume)
```

---

## Quick health check

After starting the containers, verify everything responds properly:

1. **API healthcheck:** `GET http://localhost:3333/health` should return `{"status":"ok"}`.
2. **Web app:** visit `http://localhost:3000` and sign in with the Administrator code printed by the seed.
3. **Public calendar:** visit `http://localhost:3000/agenda-anual` (should load without login).
