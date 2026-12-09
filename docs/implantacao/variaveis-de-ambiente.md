# Variáveis de ambiente

O Servus organiza as variáveis de ambiente em **três arquivos** (todos ignorados pelo Git — nunca faça commit de arquivos `.env` reais).

---

## 1. Raiz do projeto (`.env`)

Usado pelo `docker-compose.yml` para inicializar o container PostgreSQL local (`db`) e montar a URL interna do banco para a API em Docker.

| Variável | Obrigatória | Exemplo | Descrição |
| :------- | :---------: | :------ | :-------- |
| `POSTGRES_USER` | Sim | `servus` | Usuário do PostgreSQL no container Docker. |
| `POSTGRES_PASSWORD` | Sim | `senha-forte` | Senha do usuário do PostgreSQL. |
| `POSTGRES_DB` | Sim | `servus_db` | Nome do banco de dados criado no container. |

---

## 2. API (`apps/api/.env`)

Todas as variáveis abaixo são validadas na inicialização por um schema **Zod** em `apps/api/src/config/env.js`. Se alguma variável obrigatória estiver ausente ou inválida, a API falha imediatamente com a lista de pendências.

### Banco de dados e servidor

| Variável | Obrigatória | Padrão | Descrição |
| :------- | :---------: | :----- | :-------- |
| `DATABASE_URL` | **Sim** | — | Connection string PostgreSQL usada em runtime (suporta connection poolers como Supabase Pooler). |
| `DIRECT_URL` | Para migrações | — | Conexão direta ao PostgreSQL usada pelo Prisma CLI nas migrações (`prisma.config.js`). |
| `NODE_ENV` | Não | `development` | Ambiente de execução: `development`, `test` ou `production`. |
| `PORT` | Não | `3333` | Porta HTTP em que a API escuta. |
| `CORS_ORIGIN` | Não | `http://localhost:3000` | Origens permitidas no CORS, separadas por vírgula (ex.: `https://app.igreja.org,https://www.igreja.org`). |
| `APP_TIME_ZONE` | Não | `America/Sao_Paulo` | Fuso horário IANA válido usado nos cálculos de ciclos, lembretes e agenda. |
| `DOCS_ENABLED` | Não | `true` em dev / `false` em prod | Habilita a documentação Swagger em `/docs`. **Mantenha desligada em produção.** |
| `TRUST_PROXY` | Não | `0` | Número de proxies reversos confiáveis à frente da API. **Defina `1` em produção** atrás de Nginx, Caddy, Render ou Cloudflare para que o rate limit identifique o IP real. |

### Segurança e criptografia

| Variável | Obrigatória | Requisito | Descrição |
| :------- | :---------: | :-------- | :-------- |
| `JWT_SECRET` | **Sim** | Mínimo 32 caracteres | Chave HMAC HS256 para assinatura de access tokens (`15m`) e tokens de ativação (`30m`). |
| `CREDENTIAL_NUMBER_SECRET` | **Sim** | Mínimo 32 caracteres | Segredo usado para derivar o hash (`HMAC`/hash seguro) e criptografar códigos temporários de credencial. |

!!! tip "Gerando segredos fortes"
    Gere chaves aleatórias distintas para cada segredo com OpenSSL:
    ```sh
    openssl rand -base64 48
    ```

### Seed inicial (opcional)

| Variável | Obrigatória | Padrão | Descrição |
| :------- | :---------: | :----- | :-------- |
| `SEED_ADMIN_NAME` | Não | `Administrador` | Nome exibido na credencial inicial de Administrador criada por `make db-seed`. |
| `SEED_DEVELOPER_NAME` | Não | `Desenvolvedor` | Nome exibido na credencial inicial de Desenvolvedor criada por `make db-seed`. |

### Notificações Web Push (opcional)

Se não forem preenchidas, a API continua funcionando normalmente com Web Push desativado (exibindo um aviso nos logs).

| Variável | Obrigatória | Exemplo | Descrição |
| :------- | :---------: | :------ | :-------- |
| `VAPID_PUBLIC_KEY` | Opcional | `BEl6...` | Chave pública VAPID gerada via `make push-keys`. |
| `VAPID_PRIVATE_KEY` | Opcional | `x9K2...` | Chave privada VAPID (mantenha em segredo). |
| `VAPID_SUBJECT` | Opcional | `mailto:contato@igreja.org` | Contato do administrador; deve começar com `mailto:` ou `https://`. |

### Integração com Google Agenda (opcional)

Se não forem configuradas, a sincronização com Google Agenda fica desativada sem afetar o restante da plataforma.

| Variável | Obrigatória | Padrão | Descrição |
| :------- | :---------: | :----- | :-------- |
| `GOOGLE_CLIENT_ID` | Opcional | — | Client ID OAuth 2.0 do Google Cloud Console. |
| `GOOGLE_CLIENT_SECRET` | Opcional | — | Client Secret OAuth 2.0. |
| `GOOGLE_CALENDAR_REDIRECT_URI` | Opcional | — | URL de callback da API (ex.: `https://api.igreja.org/google-calendar/callback`). |
| `GOOGLE_CALENDAR_APP_RETURN_URL` | Opcional | — | URL do frontend para onde o usuário retorna após autorizar (ex.: `https://app.igreja.org/profile`). |
| `GOOGLE_CALENDAR_TOKEN_SECRET` | Recomendada | fallback para `JWT_SECRET` | Chave dedicada (mínimo 32 caracteres) para criptografar os tokens OAuth salvos no banco. |
| `GOOGLE_CALENDAR_EVENT_DURATION_MINUTES` | Não | `120` | Duração padrão (15 a 480 minutos) dos eventos criados no Google Agenda. |

---

## 3. Frontend (`apps/web/.env`)

| Variável | Obrigatória | Exemplo | Descrição |
| :------- | :---------: | :------ | :-------- |
| `NEXT_PUBLIC_API_HOST` | **Sim** | `https://api.igreja.org` | URL pública da API acessada pelo navegador do usuário (sem barra no final). |
