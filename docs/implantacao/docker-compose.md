# Subida com Docker Compose

O Servus foi preparado para rodar em containers Docker com PostgreSQL 16, API REST (`servus-api`) e frontend PWA (`servus-web`), gerenciados de forma prática pelo `Makefile` da raiz.

---

## Pré-requisitos

- **Docker** e **Docker Compose** (plugin `docker compose`);
- **Make**;
- **Node.js `>= 24.21`** e **npm `>= 11.19`** (caso utilize `make setup` / migrações fora do container).

---

## Passo a passo para subir a instância

### 1. Clone o repositório e prepare os arquivos de ambiente

```sh
git clone https://github.com/DanVi-Solutions/ServusApp.git
cd ServusApp
make setup
```

O `make setup` instala as dependências do workspace, gera o cliente Prisma e cria os três arquivos de ambiente (caso ainda não existam):

- `.env` (credenciais do container PostgreSQL);
- `apps/api/.env` (configurações da API, segredos e integrações);
- `apps/web/.env` (endereço público da API consumido pelo frontend).

Preencha as variáveis seguindo a [Referência de variáveis de ambiente](variaveis-de-ambiente.md).

!!! warning "Importante sobre `NEXT_PUBLIC_API_HOST`"
    A variável `NEXT_PUBLIC_API_HOST` de `apps/web/.env` é injetada no bundle do Next.js **durante o build da imagem Docker** (como `build arg` no `docker-compose.yml`). Sempre que alterá-la, reconstrua o container `web` com `make up APP=web`.

---

### 2. Suba o banco de dados e aplique migrações + seed inicial

```sh
make db-up        # inicia apenas o container PostgreSQL (porta 5432)
make db-migrate   # aplica as migrações do Prisma (ou `npm run db:deploy` em produção)
make db-seed      # cria a conta inicial de Desenvolvedor e Administrador
```

Ao rodar `make db-seed`, o terminal exibirá os **códigos de credencial iniciais** (`DEV-...` e `SVS-...`). **Guarde ambos em local seguro**, pois eles são necessários para o primeiro acesso à plataforma.

!!! tip "Personalizando o nome inicial no seed"
    Você pode definir `SEED_ADMIN_NAME` e `SEED_DEVELOPER_NAME` em `apps/api/.env` antes de executar `make db-seed` para criar as credenciais já com os nomes desejados.

---

### 3. Suba toda a stack em produção (containers)

```sh
make up
```

Esse comando constrói as imagens e inicia os três serviços definidos no `docker-compose.yml` (que fixa `name: servus` para manter nomes consistentes de projeto, rede e volumes, independentemente do nome da pasta local):

| Container | Serviço | Porta padrão | Função |
| :-------- | :------ | :----------: | :----- |
| `servus-db` | `db` (`postgres:16-alpine`) | `5432` | Banco de dados PostgreSQL com volume persistente `db_data`. |
| `servus-api` | `api` | `3333` | API REST Express 5 + Prisma 7 + jobs em background. |
| `servus-web` | `web` | `3000` | Aplicação web PWA Next.js 16. |

---

## Comandos úteis do `Makefile`

Todos os comandos de ciclo de vida aceitam o parâmetro opcional `APP=web` ou `APP=api`:

```sh
make ps              # verifica status dos containers
make logs            # acompanha logs de todos os serviços
make logs APP=api    # acompanha logs apenas da API
make restart APP=api # reinicia apenas a API
make up APP=web      # recompila e sobe apenas o frontend
make down            # derruba os containers (preserva o volume db_data)
```

---

## Verificação rápida de saúde

Após subir os containers, confirme se tudo responde corretamente:

1. **Healthcheck da API:** `GET http://localhost:3333/health` deve retornar `{"status":"ok"}`.
2. **Aplicação web:** acesse `http://localhost:3000` e entre com o código do Administrador gerado no seed.
3. **Agenda pública:** acesse `http://localhost:3000/agenda-anual` (deve carregar sem login).
