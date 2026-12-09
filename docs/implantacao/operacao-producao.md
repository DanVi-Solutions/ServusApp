# Operação em produção

Este guia reúne as recomendações essenciais para manter uma instância própria do Servus segura, rápida e estável em produção.

---

## Checklist antes de colocar no ar

- [x] **HTTPS ativo** tanto para o frontend (`web`) quanto para a API (`api`) — obrigatório para instalar o PWA, usar Web Push e autenticar o Google Agenda.
- [x] **Segredos exclusivos e fortes** (`>= 32 caracteres`) para `JWT_SECRET`, `CREDENTIAL_NUMBER_SECRET` e `GOOGLE_CALENDAR_TOKEN_SECRET`.
- [x] **`CORS_ORIGIN` restrito** apenas ao domínio oficial do frontend (ex.: `https://app.suaigreja.org`).
- [x] **`TRUST_PROXY=1`** (ou o número real de proxies à frente da API) para o rate limit identificar o IP real de cada cliente.
- [x] **`DOCS_ENABLED=false`** (já é o padrão quando `NODE_ENV=production`) para não expor o Swagger `/docs` publicamente.
- [x] **`APP_TIME_ZONE`** configurado com o fuso horário real da igreja (ex.: `America/Sao_Paulo`).
- [x] **Backups periódicos do PostgreSQL** configurados.

---

## Proxy reverso e HTTPS

O modelo mais comum em VPS ou nuvem é colocar **Caddy** ou **Nginx** na frente dos containers `web` (`:3000`) e `api` (`:3333`) cuidando automaticamente dos certificados TLS (Let's Encrypt):

=== "Caddy (Caddyfile)"

    ```caddy
    app.suaigreja.org {
        reverse_proxy localhost:3000
    }

    api.suaigreja.org {
        reverse_proxy localhost:3333
    }
    ```

=== "Nginx"

    ```nginx
    server {
        listen 443 ssl http2;
        server_name api.suaigreja.org;

        location / {
            proxy_pass http://127.0.0.1:3333;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
    }
    ```

!!! warning "Não esqueça do `TRUST_PROXY`"
    Se `TRUST_PROXY=0` atrás de Nginx/Caddy/Render/Cloudflare, todos os usuários parecerão vir do mesmo IP do proxy — e o rate limit global poderá bloquear toda a igreja ao mesmo tempo. A própria API registra um alerta nos logs se detectar `NODE_ENV=production` com `TRUST_PROXY=0`.

---

## Backup e restauração do PostgreSQL

### Gerar backup (usando o container `servus-db`)

```sh
docker exec -t servus-db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists > backup-servus-$(date +%F).sql
```

### Restaurar um backup

```sh
cat backup-servus-2026-12-08.sql | docker exec -i servus-db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

*(Caso utilize PostgreSQL gerenciado, como Supabase, Neon ou RDS, prefira os snapshots automáticos do provedor combinados com `pg_dump` periódico.)*

---

## Atualização de versão

Para atualizar a instância com segurança:

1. **Faça um backup do banco** antes de aplicar novas migrações.
2. Opcionalmente, ative o **Modo de Manutenção** (ver abaixo) caso a atualização envolva mudanças grandes de schema.
3. Baixe a nova versão da branch `main` (ou tag de release):
   ```sh
   git pull origin main
   ```
4. Aplique as migrações de produção do Prisma:
   ```sh
   npm run db:deploy
   ```
5. Reconstrua e suba os containers atualizados:
   ```sh
   make up
   ```
6. Desative o Modo de Manutenção (se tiver ativado) e valide `GET /health`.

---

## Modo de manutenção

O Servus possui um **Modo de Manutenção** persistido na tabela `system_config` (`maintenanceMode`) e controlado exclusivamente pela conta com papel **`DEVELOPER`** (em `/settings` ou via `PATCH /system/config`).

Quando o modo de manutenção está ativo:

- a API responde `503 Service Unavailable` com código `MAINTENANCE_MODE` para usuários comuns;
- o frontend exibe automaticamente a tela informativa de manutenção e encerra sessões ativas de não-desenvolvedores;
- apenas a conta `DEVELOPER` continua acessando para validar a instância e desativar a manutenção ao finalizar.
