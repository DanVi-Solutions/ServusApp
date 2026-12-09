# Ambiente local

Este guia mostra como configurar o ambiente de desenvolvimento completo do **ServusApp** na sua máquina em poucos minutos.

---

## Pré-requisitos

| Ferramenta | Versão mínima |
| :--------- | :------------ |
| **Node.js** | `>= 24.21.0` |
| **npm** | `>= 11.19.0` |
| **Docker** & **Docker Compose** | Qualquer versão recente |
| **Make** | Qualquer versão padrão |

---

## Setup inicial

```sh
git clone https://github.com/DanVi-Solutions/ServusApp.git
cd ServusApp
make setup
```

O comando `make setup`:

1. Executa `npm install` na raiz (instalando todos os workspaces);
2. Copia `.env.template → .env`, `apps/api/.env.example → apps/api/.env` e `apps/web/.env.example → apps/web/.env` (sem sobrescrever se já existirem);
3. Executa `npm run db:generate` para gerar o Prisma Client.

### Preencha as variáveis locais mínimas

- Em `.env`: defina `POSTGRES_USER`, `POSTGRES_PASSWORD` e `POSTGRES_DB`.
- Em `apps/api/.env`: configure `DATABASE_URL` e `DIRECT_URL` apontando para `localhost:5432` e preencha `JWT_SECRET` e `CREDENTIAL_NUMBER_SECRET` (mínimo 32 caracteres cada).
- Em `apps/web/.env`: confirme `NEXT_PUBLIC_API_HOST="http://localhost:3333"`.

### Suba o banco e inicialize os dados

```sh
make db-up        # sobe o PostgreSQL 16 em Docker
make db-migrate   # aplica as migrações Prisma
make db-seed      # cria as credenciais iniciais (DEVELOPER e ADMINISTRATOR)
make dev          # inicia API + Web em modo watch com Turborepo
```

---

## Endereços em desenvolvimento

| Serviço | URL |
| :------ | :-- |
| **Aplicação Web (PWA)** | `http://localhost:3000` |
| **Agenda anual pública** | `http://localhost:3000/agenda-anual` |
| **API REST** | `http://localhost:3333` |
| **Healthcheck da API** | `http://localhost:3333/health` |
| **Documentação Swagger (OpenAPI)** | `http://localhost:3333/docs` |

---

## Comandos do dia a dia

### Rodar apenas uma aplicação

```sh
make dev APP=api    # sobe o banco + apenas a API (node --watch)
make dev APP=web    # apenas o frontend (next dev)
```

### Banco de dados (Prisma)

```sh
make db-migrate     # cria/aplica migrações em desenvolvimento
make db-seed        # popula credenciais iniciais (idempotente)
make db-studio      # abre o Prisma Studio no navegador
npm run db:generate # regenera o Prisma Client após editar schema.prisma
```

### Qualidade, testes e build

Antes de abrir um Pull Request, execute a suíte completa na raiz do monorepo:

```sh
npm run format   # formata JS, JSX, MJS, CJS e MD com Prettier
npm run lint     # executa ESLint em todos os workspaces (max-warnings 0 na API)
npm run test     # executa Jest + Supertest via Turborepo
npm run build    # valida o build da API e do Next.js
```

!!! tip "Ferramenta de testes da API"
    A API utiliza **Jest 30** + **Supertest** com preset compartilhado em `packages/jest-presets/node` (transformação via `esbuild`). Os rate limits são automaticamente desabilitados quando `NODE_ENV=test`.
