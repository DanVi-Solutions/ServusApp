# Arquitetura geral

O **Servus** é estruturado como um **monorepo** gerenciado com **npm workspaces** e orquestrado pelo **Turborepo**, mantendo separação clara entre a aplicação web (PWA), a API REST e os pacotes compartilhados.

---

## Estrutura do monorepo

```text
ServusApp/
├── apps/
│   ├── api/                 # API REST · Node.js >=24.21, Express 5, Prisma 7, PostgreSQL 16
│   └── web/                 # Aplicação Web (PWA) · Next.js 16 (App Router), React 19
├── packages/
│   ├── ui/                  # Componentes React compartilhados
│   ├── logger/              # Logger isomórfico
│   ├── eslint-config/       # Presets ESLint (next, server, library, react-internal)
│   └── jest-presets/        # Preset Jest + esbuild transformer para Node
├── docker-compose.yml       # Orquestração db + api + web
├── Makefile                 # Atalhos de setup, dev, banco e Docker
└── turbo.json               # Pipeline de build, dev, lint e test
```

---

## Visão de alto nível dos componentes

```mermaid
flowchart LR
    subgraph Client["Navegador / Celular (PWA)"]
        WEB["Next.js 16 + React 19<br/>(apps/web)"]
        SW["Service Worker<br/>(public/sw.js)"]
    end

    subgraph Backend["Servus API (apps/api)"]
        EXP["Express 5<br/>Segurança, CORS, Rate Limit"]
        MOD["14 Módulos de Domínio<br/>Routes → Validation → Service/Policy → Repo"]
        JOBS["6 Jobs em Background<br/>Escalas, Agenda, Demandas, Sessões, Notificações, Check-in"]
        DOCS["OpenAPI / Swagger<br/>(/docs gerado via Zod)"]
    end

    subgraph Storage["Persistência"]
        PG[("PostgreSQL 16<br/>(Prisma 7 + @prisma/adapter-pg)")]
    end

    subgraph External["Serviços Externos Opcionais"]
        PUSH["Web Push (VAPID)"]
        MUSIC["Deezer / LRCLIB / ReccoBeats"]
    end

    WEB -- "REST JSON + Bearer JWT" --> EXP
    EXP --> MOD
    EXP --> DOCS
    MOD --> PG
    JOBS --> PG
    MOD --> PUSH
    JOBS --> PUSH
    PUSH -. "Push notification" .-> SW
    MOD --> MUSIC
```

---

## Fluxo de autenticação sem senha e sessões

O Servus substitui senhas por **códigos de credencial** e usa sessões curtas de acesso combinadas com refresh tokens rotacionados:

```mermaid
sequenceDiagram
    participant U as Usuário (PWA)
    participant API as Servus API
    participant DB as PostgreSQL

    U->>API: POST /auth/login { credentialNumber }
    API->>DB: Busca por SHA-256(credentialNumber)
    alt Status PENDING ou RECOVERING
        API-->>U: Retorna activationToken (JWT 30m) + dados de ativação
        U->>API: POST /credentials/me/first-access (ou complete-recovery)
        API->>DB: Atualiza status=ACTIVE, salva novo código (hash)
        API-->>U: Retorna novo código definitivo + accessToken (15m) + refreshToken (30d)
    else Status ACTIVE
        API->>DB: Cria RefreshToken (hash SHA-256, 30 dias)
        API-->>U: Retorna accessToken (JWT 15m) + refreshToken (30d)
    end

    Note over U,API: Quando o accessToken expira (401)
    U->>API: POST /auth/refresh { refreshToken }
    API->>DB: Rotaciona token (salva previousTokenHash + rotatedAt)
    API-->>U: Novo par accessToken + refreshToken
```

### Fluxo de login por QR Code (Desktop ← Celular Principal)

Em computadores, o login pode ser aprovado diretamente pelo **celular principal** sem digitar o código da credencial:

```mermaid
sequenceDiagram
    participant DESK as Navegador (Desktop)
    participant API as Servus API
    participant DB as PostgreSQL
    participant CEL as Celular Principal

    DESK->>API: POST /auth/qr-login
    API->>DB: Salva QrLoginRequest (codeHash, pollTokenHash, TTL 2m)
    API-->>DESK: Retorna qrCode ("SERVUS:LOGIN:...") + pollToken
    loop A cada 2s (enquanto aba ativa)
        DESK->>API: POST /auth/qr-login/status { pollToken }
        API-->>DESK: status = PENDING
    end
    CEL->>API: POST /auth/qr-login/preview { qrCode }
    API-->>CEL: userAgent do navegador solicitante
    CEL->>API: POST /auth/qr-login/approve { qrCode }
    API->>DB: Valida celular principal + limite (4) e aprova pedido
    DESK->>API: POST /auth/qr-login/status { pollToken }
    API->>DB: Consome pedido e abre RefreshToken (FOR UPDATE)
    API-->>DESK: status = APPROVED + session { accessToken, refreshToken }
```

### Decisões de segurança importantes

- **Nunca armazena código definitivo em texto puro:** após a ativação, apenas `credentialNumberHash` (SHA-256 com segredo `CREDENTIAL_NUMBER_SECRET`) permanece no banco. O campo `credentialNumberEncrypted` existe apenas enquanto a conta está `PENDING` ou `RECOVERING` para a liderança poder entregar o convite.
- **Rotação de refresh token:** cada renovação emite um novo token e guarda o hash anterior (`previousTokenHash`) para lidar com chamadas concorrentes com segurança e detectar reuso indevido.
- **Controle de dispositivos com lock transacional:** contas não-admin/dev têm limite máximo de **4 sessões ativas**, garantido por transação com `SELECT ... FOR UPDATE` na abertura da sessão (`sessionsRepository.open`), somado à governança exclusiva pelo **celular principal**.
- **QR Code oficial de check-in criptografado:** o código oficial da igreja (`SERVUS:CI:...`) é armazenado em `system_config` como hash `HMAC-SHA256` e texto cifrado em `AES-256-GCM` (com chave derivada de `CREDENTIAL_NUMBER_SECRET`), validado em tempo constante (`timingSafeEqual`).
- **Headers de segurança e limite de payload:** `x-powered-by` desativado, middleware `securityHeaders` na API, `Permissions-Policy: camera=(self)` no Next.js para uso restrito da câmera pela própria origem, corpo JSON limitado a `100kb` e rate limits em camadas.
