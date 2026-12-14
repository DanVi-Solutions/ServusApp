# Local Environment

This guide covers everything needed to run the Servus monorepo locally for development, database migrations, linting, and testing.

## Prerequisites

- **Node.js** `>= 24.21.0`
- **npm** `>= 11.19.0`
- **Docker** and **Docker Compose** (for PostgreSQL)
- **Make** (optional, recommended for shortcuts)

## Initial Setup

1. Clone the repository and enter the project directory:

   ```bash
   git clone https://github.com/DanVi-Solutions/ServusApp.git
   cd ServusApp
   ```

2. Run the automated setup command to install dependencies and generate the base environment files (`.env`, `apps/api/.env`, and `apps/web/.env`):

   ```bash
   make setup
   ```

3. Start the database, apply Prisma migrations, and run the seed script:

   ```bash
   make db-up
   make db-migrate
   make db-seed
   ```

4. Start both applications in development mode:

   ```bash
   make dev
   ```

## Local URLs

Once running, the following endpoints are available locally:

| Service | URL | Description |
| :--- | :--- | :--- |
| **Web App (Frontend)** | `http://localhost:3000` | Main Next.js application |
| **Public Annual Schedule** | `http://localhost:3000/agenda-anual` | Public church event calendar |
| **API (Backend)** | `http://localhost:3333` | Express 5 REST API |
| **Health Check** | `http://localhost:3333/health` | API and database health status |
| **Swagger / OpenAPI Docs** | `http://localhost:3333/docs` | Interactive API documentation |

## Common Commands

### Running Individual Apps

To start only the API or only the Web app:

```bash
make dev APP=api
make dev APP=web
```

### Database & Prisma

From the API workspace (`apps/api`) or via Make targets:

```bash
# Start / stop local PostgreSQL container
make db-up

# Apply pending migrations in development
make db-migrate

# Populate initial data
make db-seed

# Open Prisma Studio
npm --workspace=apps/api exec prisma studio

# Regenerate Prisma Client after schema changes
npm --workspace=apps/api exec prisma generate
```

### Quality, Formatting, Linting, Tests, and Build

From the repository root:

```bash
# Format files with Prettier
npm run format

# Run ESLint across workspaces
npm run lint

# Run unit and integration test suites (Jest 30 + Supertest)
npm run test

# Build workspaces for production verification
npm run build
```

> [!NOTE]
> The test suite uses **Jest 30** and **Supertest**, with shared configuration from `packages/jest-presets/node`.

## Next Steps

- Review the [Architecture](arquitetura.md) to understand the monorepo layout and security flows.
- Explore the [Backend](backend.md) and [Frontend](frontend.md) technical guides.
- Inspect the [API Reference](referencia-api.md) or browse `http://localhost:3333/docs` locally.
