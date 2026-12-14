# Backend e banco de dados

A API do Servus (`apps/api`) é escrita em **JavaScript moderno (ESM)** sobre **Node.js `>= 24.21`**, utilizando **Express 5**, **Prisma 7** (`@prisma/adapter-pg`), **Zod 4** e **`jose`** para JWT.

---

## Organização modular

Cada domínio de negócio vive em `apps/api/src/modules/<modulo>/` seguindo uma separação rígida de responsabilidades:

| Arquivo | Responsabilidade |
| :------ | :--------------- |
| `*.routes.js` | Declara rotas usando `createDocumentedRouter`, middlewares (`authenticate`, rate limits) e metadados OpenAPI. |
| `*.validation.js` | Schemas **Zod** de validação de `params`, `query` e `body`. |
| `*.responses.js` | Schemas **Zod** de resposta utilizados na geração automática do OpenAPI (`/docs`). |
| `*.controller.js` | Adaptação HTTP (lê dados validados e devolve status/JSON); **sem regra de negócio**. |
| `*.service.js` | Orquestração das regras de negócio, integrações e disparo de notificações. |
| `*.policy.js` | Regras de autorização por papel (`Role`) e vínculo de ministério (`Department`). |
| `*.repository.js` | Acesso exclusivo ao banco de dados via Prisma Client. |
| `__tests__/*.test.js` | Testes unitários e de integração do módulo. |

### Os 15 módulos montados (`src/routes.js`)

`auth` · `sessions` · `credentials` · `departments` · `availabilities` · `unavailabilities` · `recurring-events` · `agenda` · `schedules` · `demands` · `songs` · `change-requests` · `notifications` · `reports` · `system`

### Infraestrutura compartilhada (`src/shared/`) e helpers de domínio

- `auth/`: hierarquia `roles.js`, assinatura/verificação de tokens (`tokens.js`), hash de códigos (`credentialNumberHash.js`), sessão, limite de dispositivos (`deviceLimit.js`, `MAX_DEVICES = 4`), governança de celular principal (`primaryDevice.js`, `PRIMARY_CLAIM_WINDOW_MS = 10 min`, detecção de User-Agent móvel) e verificação de acesso a ministérios.
- `modules/auth/qr-login.{service,repository}.js`: emissão, pré-visualização, aprovação pelo celular principal e polling do login por QR Code (`SERVUS:LOGIN:`, TTL 2 min).
- `modules/system/check-in-qr.js`: geração, cifragem (`AES-256-GCM`), hash (`HMAC-SHA256`) e comparação em tempo constante (`timingSafeEqual`) do QR Code oficial de check-in (`SERVUS:CI:`).
- `docs/`: `createDocumentedRouter`, gerador OpenAPI a partir dos schemas Zod e montagem do Swagger UI em `/docs`.
- `errors/`: classe `AppError`, tradução de erros Prisma (`P2002` → 409, `P2025` → 404, `P2003` → 409) e `errorHandler` global.
- `middlewares/`: `authenticate`, `validate`, `rateLimit` e `securityHeaders`.
- `time/`: cálculos com fuso horário `APP_TIME_ZONE` usando `Temporal` (`zonedTime`, `scheduleWindow`, `agendaWindow`, `agendaSlots`, `worshipServices`).
- `schedules.overlap.js` / `schedules.attendance.js` / `schedules.subschedules.js` (em `modules/schedules/`): validação do bloqueio de **1h40** entre escalas (`SCHEDULE_BLOCK_MINUTES = 100`), janela de confirmação e check-in (`checkInWindowOf(scheduleAt, endsAt)`, aberta 10 min antes do início até `23:59` do último dia) e divisão/deslocamento de subescalas diárias em eventos de vários dias.
- `modules/reports/reports.snapshots.js`: consolidação e retenção de snapshots mensais por ministério (`SNAPSHOT_RETENTION_MONTHS = 12`, via `captureSnapshotsBefore` e `pruneOldSnapshots`).
- `audit/`: registro estruturado de auditoria (`auditLog.js`).

---

## Jobs em background (`src/server.js`)

Ao iniciar o servidor, **6 rotinas periódicas** são registradas (e encerradas graciosamente em `SIGINT` / `SIGTERM` junto com `prisma.$disconnect()`):

| Job | Arquivo | Intervalo | O que executa |
| :-- | :------ | :-------: | :------------ |
| **Limpeza de escalas** | `schedules.cleanup.js` | 1 hora | Captura snapshots mensais (`captureSnapshotsBefore`), apaga escalas de ciclos anteriores (`scheduleWindow().purgeBefore`) e remove snapshots com mais de 12 meses (`pruneOldSnapshots`). |
| **Limpeza de demandas** | `demands.cleanup.js` | 1 hora | Remove demandas com status `COMPLETED` concluídas há mais de **15 dias**. |
| **Limpeza de sessões** | `sessions.cleanup.js` | 1 hora | Remove registros expirados de `RefreshToken` e `QrLoginRequest`. |
| **Agenda anual** | `agenda.jobs.js` | 5 minutos | Converte eventos publicados que entraram na janela editável em escalas por ministério/horário (aplicando `AgendaEventDepartment.leadMinutes`) e purga eventos de ciclos passados. |
| **Notificações** | `notifications.jobs.js` (`startNotificationJobs`) | 5 minutos | 1) Anuncia abertura de novo ciclo de escalas; 2) Envia lembrete mensal de disponibilidade (7 dias antes do fim do mês, a partir das 9h); 3) Avisa líderes e `SCHEDULER_MANAGER` (`scheduleManagersOf`) sobre presenças não confirmadas no início da escala; 4) Envia lembretes 24h antes da escala; 5) Limpa notificações antigas (lidas > 15d, após escala > 24h, qualquer uma > 60d). |
| **Lembrete de check-in** | `notifications.jobs.js` (`startCheckInReminderJob`) | **1 minuto** | Envia `CHECK_IN_REMINDER` quando a janela de check-in abre (**10 minutos antes** da escala, `CHECK_IN_OPENS_BEFORE`) para quem ainda não fez check-in, gravando `checkInReminderSentAt`. |

*(A tabela `job_marker` garante idempotência para avisos mensais/por ciclo, evitando reenvios mesmo após reinicializações da API.)*

---

## Modelo de dados (Diagrama ER)

O schema completo está em `apps/api/prisma/schema.prisma`. Todas as chaves primárias utilizam **UUIDv7** (`@default(uuid(7)) @db.Uuid`).

```mermaid
erDiagram
    Credential ||--o{ RefreshToken : "possui sessões"
    Credential ||--o{ QrLoginRequest : "login QR"
    Credential ||--o{ CredentialDepartment : "participa"
    Department ||--o{ CredentialDepartment : "contém"
    Credential ||--o{ Availability : "turnos semanais"
    Credential ||--o{ Unavailability : "ausências"
    Credential ||--o{ Notification : "recebe"
    Credential ||--o{ PushSubscription : "inscreve"
    RefreshToken ||--o{ PushSubscription : "vincula"

    Department ||--o{ Schedule : "possui"
    Department ||--o{ MonthlyReportSnapshot : "snapshots mensais"
    Schedule ||--o{ Schedule : "subescalas"
    RecurringEvent ||--o{ RecurringEventDepartment : "aplica em"
    Department ||--o{ RecurringEventDepartment : "vinculado"
    RecurringEvent ||--o{ Schedule : "gera"

    AgendaEvent ||--o{ AgendaEventDepartment : "envolve"
    Department ||--o{ AgendaEventDepartment : "vinculado"
    AgendaEvent ||--o{ Schedule : "gera"

    Schedule ||--o{ CredentialSchedule : "escala"
    Credential ||--o{ CredentialSchedule : "escalado"
    Schedule ||--o{ ScheduleSong : "repertório"

    Department ||--o{ Demand : "possui"
    Demand ||--o{ DemandAssignee : "atribuída"
    Credential ||--o{ DemandAssignee : "responsável"
```

### Principais entidades auxiliares

- **`Credential.phone`**: campo opcional (`VarChar(20)`) retornado **apenas** nos schemas de resposta da própria conta (`ownCredential`, `ownCredentialWithNumber`, `ownCredentialWithOptionalNumber`). Administradores e desenvolvedores não informam telefone.
- **`RefreshToken`**: além dos tokens rotacionados (`tokenHash`, `previousTokenHash`, `rotatedAt`), armazena `primaryAt` (controle do celular principal) e `deviceName` (`VarChar(40)`).
- **`QrLoginRequest`**: armazena pedidos temporários de login por QR Code (`codeHash`, `pollTokenHash`, `userAgent`, `credentialId`, `approvedAt`, `expiresAt`).
- **`JobMarker`**: chave/valor persistente que marca ciclos já anunciados pelos jobs automáticos.
- **`SystemConfig`**: registro singleton (`id = "default"`) que armazena `maintenanceMode`, `checkInCodeHash`, `checkInCodeEncrypted` e `checkInCodeUpdatedAt`.
- **`Schedule`**: além de `requireCheckInQr` (padrão `true`), armazena `endsAt`, `isMultiDay` e `parentScheduleId` (autorrelação `ScheduleSubSchedules` para subescalas diárias).
- **`RecurringEvent` e `AgendaEvent`**: passam a registrar horários de término (`RecurringEvent.endTimes` e `AgendaEvent.endsAt`).
- **`AgendaEventDepartment`**: substitui a antiga chave única de 1h pelo campo `leadMinutes` (antecedência em minutos configurável por ministério, padrão `60`).
- **`MonthlyReportSnapshot`**: armazena os indicadores mensais consolidados por ministério (`schedulesCount`, `publishedSchedules`, `filledSchedules`, `totalAssignments`, `confirmedAssignments`, `checkedInAssignments`, `declinedAssignments`, `pendingChanges`, `noShowAssignments`, `activeMembersCount`) por até 12 meses.
- **`CredentialDepartment`**: além do vínculo `credentialId + departmentId`, controla transferências pendentes (`pending`, `transferFromDepartmentId`, `transferRequestedById`).
- **`CredentialSchedule`**: armazena `changeStatus` (`NONE`, `REQUESTED`, `REJECTED`, `DECLINED`), `credentialChangeId`, `confirmedAt`, `checkedInAt`, `reminderSentAt` e `checkInReminderSentAt`.
- **`NotificationType.CHECK_IN_REMINDER`**: notificação disparada na abertura da janela de check-in (10 minutos antes da escala).

---

## Regras para alterações no banco

1. Edite `apps/api/prisma/schema.prisma`.
2. Gere a migração localmente com `make db-migrate` (nunca altere manualmente o banco sem migração).
3. Regere o client se necessário (`npm run db:generate`).
4. Inclua os arquivos da pasta `apps/api/prisma/migrations/` no Pull Request.
