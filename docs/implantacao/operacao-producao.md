# Operação em produção

Este guia reúne as recomendações essenciais para manter uma instância própria do Servus segura, rápida e estável em produção.

---

## Checklist antes de colocar no ar

- [x] **HTTPS ativo** tanto para o frontend (`web`) quanto para a API (`api`) — obrigatório para instalar o PWA, usar Web Push e liberar o acesso à **câmera no celular** (leitura de QR Code de check-in e login).
- [x] **Segredos exclusivos e fortes** (`>= 32 caracteres`) para `JWT_SECRET` e `CREDENTIAL_NUMBER_SECRET`.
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

!!! note "Cabeçalhos de segurança (`Permissions-Policy`)"
    O frontend (`apps/web/next.config.mjs`) envia `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()` para permitir a leitura de QR Codes pela câmera apenas na própria origem. Se o seu proxy reverso ou CDN sobrescrever cabeçalhos HTTP, garanta que `camera=(self)` seja preservado.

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

- a API verifica o modo de manutenção com precedência na autenticação e na renovação de sessão (`POST /auth/refresh`), respondendo `503 Service Unavailable` com código `MAINTENANCE_MODE` para usuários comuns mesmo antes de validar sessão encerrada ou inativa;
- o frontend exibe automaticamente a tela informativa de manutenção e bloqueia novas operações de não-desenvolvedores;
- apenas a conta `DEVELOPER` continua acessando para validar a instância e desativar a manutenção ao finalizar.

---

## Encerramento global de sessões

Para situações de manutenção crítica, atualização de segurança ou reinício geral de acessos, a conta `DEVELOPER` dispõe da ação **Encerrar todas as sessões** em `/settings` (ou via `POST /system/sessions/end-all`):

- exige confirmação digitada na interface (`ENCERRAR TODAS AS SESSÕES`);
- encerra imediatamente todas as sessões abertas de **todas as contas e todos os dispositivos** (incluindo administradores, outros desenvolvedores e aparelhos inativos), mantendo apenas a sessão de quem executou o comando;
- cada pessoa precisará entrar novamente com seu código de credencial (ou por QR Code, após reconectar o celular principal).

---

## Gestão do QR Code oficial de check-in

O QR Code usado pelos voluntários no check-in presencial é único para a igreja e fica armazenado na tabela `system_config` (hash `HMAC-SHA256` + código cifrado em `AES-256-GCM`):

- é gerado automaticamente no seed inicial ou na primeira consulta a `GET /system/check-in-qr`;
- pode ser visualizado e exportado em `/settings` (em cartaz **Banner do Servus** ou imagem pura **Só o QR Code**) por `GENERAL_MANAGER`, `ADMINISTRATOR` e `DEVELOPER`;
- pode ser redefinido a qualquer momento por `ADMINISTRATOR` ou `DEVELOPER` (exigindo confirmação digitada `REDEFINIR` na UI ou chamada a `POST /system/check-in-qr/rotate`), invalidando imediatamente o código antigo em caso de vazamento do cartaz.
