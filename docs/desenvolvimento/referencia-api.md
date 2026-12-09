# Referência da API

A API REST do Servus gera automaticamente sua especificação **OpenAPI** a partir dos schemas **Zod** de cada módulo (`createDocumentedRouter`).

Em desenvolvimento, a documentação interativa **Swagger UI** fica disponível em:

```text
http://localhost:3333/docs
```

---

## Convenções gerais

### Autenticação
- Rotas privadas exigem o cabeçalho:
  ```http
  Authorization: Bearer <accessToken>
  ```
- O `accessToken` é um JWT HS256 válido por **15 minutos**.
- Quando expirado, renove a sessão via `POST /auth/refresh` usando o `refreshToken` (válido por **30 dias**, com rotação a cada uso).

### Formato padrão de erros

Todos os erros são normalizados pelo `errorHandler`:

```json
{
  "error": "Mensagem legível descrevendo o problema",
  "details": []
}
```

| Status HTTP | Significado comum |
| :---------: | :---------------- |
| `400` | JSON malformado ou requisição inválida |
| `401` | Token ausente, inválido ou expirado |
| `403` | Credencial autenticada, mas sem permissão de papel/ministério |
| `404` | Recurso ou rota não encontrados |
| `409` | Conflito de unicidade (`P2002`) ou vínculo de integridade (`P2003`) |
| `422` | Erro de validação Zod (`details` lista `{ field, message }`) ou regra de domínio |
| `429` | Limite de requisições atingido (Rate Limit) |
| `503` | Sistema em modo de manutenção (`details.code = "MAINTENANCE_MODE"`) |

---

## Limites de requisição (Rate Limit)

Todos os limitadores usam janela de **15 minutos** e retornam headers no padrão `draft-8` (`RateLimit`, `RateLimit-Policy`):

| Escopo | Limite (por 15 min) |
| :----- | :-----------------: |
| Global da API (exceto `/health`) | `1500` |
| Leituras públicas (`/agenda/public`, `/system/status`) | `300` |
| Renovação de sessão (`/auth/refresh`) e logout (`/auth/logout`) | `120` |
| Catálogo de músicas (Deezer / LRCLIB / ReccoBeats) | `120` |
| Alterações de inscrição Web Push | `30` |
| Callback OAuth Google Agenda | `30` |
| Geração de URL OAuth Google Agenda | `20` |
| Login (`/auth/login`) | `10` |
| Notificação push de teste | `10` |

---

## Mapa completo de endpoints

### Saúde e Sistema (`/health`, `/system`)

| Método | Endpoint | Descrição |
| :----- | :------- | :-------- |
| `GET` | `/health` | Healthcheck simples (`{ "status": "ok" }`) |
| `GET` | `/system/status` | Consultar status público do sistema (ex.: modo de manutenção) |
| `GET` | `/system/config` | Consultar configurações do sistema |
| `PATCH` | `/system/config` | Atualizar configurações do sistema (`DEVELOPER`) |

### Autenticação e Sessões (`/auth`, `/sessions`)

| Método | Endpoint | Descrição |
| :----- | :------- | :-------- |
| `POST` | `/auth/login` | Entrar com código de credencial |
| `POST` | `/auth/refresh` | Renovar par de tokens (rotação de refresh token) |
| `POST` | `/auth/logout` | Encerrar sessão do dispositivo atual |
| `GET` | `/sessions` | Listar dispositivos conectados do usuário |
| `GET` | `/sessions/credentials/:credentialId` | Listar dispositivos conectados de uma pessoa |
| `DELETE` | `/sessions` | Sair de todos os outros dispositivos |
| `DELETE` | `/sessions/:sessionId` | Encerrar sessão de um dispositivo específico |
| `DELETE` | `/sessions/credentials/:credentialId` | Desconectar uma pessoa de todos os dispositivos |

### Credenciais e Participantes (`/credentials`)

| Método | Endpoint | Descrição |
| :----- | :------- | :-------- |
| `GET` | `/credentials` | Listar credenciais (respeitando escopo de papel e ministério) |
| `GET` | `/credentials/me` | Consultar próprios dados |
| `GET` | `/credentials/username-availability` | Verificar disponibilidade de `@username` |
| `GET` | `/credentials/transfers` | Listar trocas de ministério aguardando aprovação |
| `GET` | `/credentials/:id` | Detalhar uma credencial |
| `POST` | `/credentials` | Criar nova credencial |
| `POST` | `/credentials/me/prepare-code` | Pré-gerar novo código definitivo |
| `POST` | `/credentials/me/first-access` | Concluir primeiro acesso (define `@username`, `phone` — exceto admin/dev — e opcionalmente corrige nome) |
| `POST` | `/credentials/me/complete-recovery` | Concluir recuperação de acesso |
| `POST` | `/credentials/:id/credential-number` | Gerar novo código de acesso/recuperação |
| `POST` | `/credentials/:id/transfer` | Solicitar ou executar troca de ministério |
| `POST` | `/credentials/transfers/:transferId/approve` | Aprovar troca de ministério |
| `POST` | `/credentials/transfers/:transferId/reject` | Recusar troca de ministério |
| `PUT` | `/credentials/:id/departments` | Definir ministérios de uma pessoa |
| `PATCH` | `/credentials/me` | Editar próprio nome, `@username` e/ou `phone` (telefone retornado apenas nas respostas da própria conta) |
| `PATCH` | `/credentials/:id/status` | Desativar ou reativar conta |
| `PATCH` | `/credentials/:id/role` | Alterar papel de uma pessoa |
| `DELETE` | `/credentials/:id` | Excluir conta (própria ou subordinada) |

### Ministérios (`/departments`)

| Método | Endpoint | Descrição |
| :----- | :------- | :-------- |
| `GET` | `/departments` | Listar todos os ministérios |
| `GET` | `/departments/me` | Listar meus ministérios |
| `GET` | `/departments/credentials/:credentialId` | Listar ministérios de uma pessoa |
| `GET` | `/departments/:id` | Detalhar um ministério |
| `GET` | `/departments/:id/credentials` | Listar membros de um ministério |
| `POST` | `/departments` | Criar ministério (`hasDemands`, `hasSongs`) |
| `PATCH` | `/departments/:id` | Editar ministério |
| `DELETE` | `/departments/:id` | Excluir ministério |

### Escalas e Trocas (`/schedules`, `/change-requests`)

| Método | Endpoint | Descrição |
| :----- | :------- | :-------- |
| `GET` | `/schedules` | Listar escalas |
| `GET` | `/schedules/window` | Consultar período liberado para edição |
| `GET` | `/schedules/me` | Listar minhas escalas |
| `GET` | `/schedules/open` | Listar escalas abertas para inscrição voluntária |
| `GET` | `/schedules/candidates` | Disponibilidade de candidatos para escala em montagem (inclui `scheduleConflict` para conflito < 1h40) |
| `GET` | `/schedules/:id` | Detalhar uma escala |
| `GET` | `/schedules/:id/available-credentials` | Sugerir pessoas disponíveis para a escala (bloqueia quem tem `scheduleConflict` < 1h40) |
| `POST` | `/schedules` | Criar escala |
| `POST` | `/schedules/auto-assign` | Distribuição automática de voluntários (pula conflitos < 1h40) |
| `POST` | `/schedules/:id/sign-up` | Inscrever-se em escala aberta (`409` se houver conflito < 1h40) |
| `POST` | `/schedules/:id/credentials` | Escalar pessoa manualmente (`409` se houver conflito < 1h40) |
| `POST` | `/schedules/:id/credentials/:credentialId/replacement` | Substituir pessoa que recusou (`409` se o substituto tiver conflito < 1h40) |
| `POST` | `/schedules/me/:assignmentId/confirmation` | Confirmar presença |
| `POST` | `/schedules/me/:assignmentId/decline` | Avisar que não vai participar |
| `POST` | `/schedules/me/:assignmentId/check-in` | Fazer check-in |
| `PATCH` | `/schedules/:id` | Editar ou publicar escala (ao mudar horário, remove conflitos < 1h40 e retorna `removedAssignees`) |
| `DELETE` | `/schedules/:id` | Excluir escala |
| `DELETE` | `/schedules/:id/sign-up` | Cancelar inscrição voluntária |
| `DELETE` | `/schedules/:id/credentials/:credentialId` | Remover pessoa da escala |
| `GET` | `/change-requests` | Listar meus pedidos de troca |
| `POST` | `/change-requests` | Solicitar troca indicando substituto |
| `POST` | `/change-requests/:assignmentId/accept` | Aceitar substituição |
| `POST` | `/change-requests/:assignmentId/reject` | Recusar substituição |
| `DELETE` | `/change-requests/:assignmentId` | Cancelar pedido de troca |

### Disponibilidade e Indisponibilidades (`/availabilities`, `/unavailabilities`)

| Método | Endpoint | Descrição |
| :----- | :------- | :-------- |
| `GET` | `/availabilities/me` | Minha grade semanal |
| `PUT` | `/availabilities/me` | Salvar minha grade semanal |
| `GET` | `/availabilities/me/worship-service` | Meu culto de domingo preferido |
| `PUT` | `/availabilities/me/worship-service` | Definir meu culto de domingo preferido |
| `GET` | `/availabilities/credentials/:credentialId` | Grade semanal de uma pessoa |
| `GET` | `/availabilities/departments/:departmentId` | Grade semanal de todo um ministério |
| `GET` | `/unavailabilities/me` | Minhas ausências cadastradas |
| `GET` | `/unavailabilities/credentials/:credentialId` | Ausências de uma pessoa |
| `GET` | `/unavailabilities/departments/:departmentId` | Ausências de um ministério |
| `POST` | `/unavailabilities` | Registrar ausência |
| `PATCH` | `/unavailabilities/:id` | Editar ausência |
| `DELETE` | `/unavailabilities/:id` | Excluir ausência |

### Agenda Anual e Eventos Recorrentes (`/agenda`, `/recurring-events`)

| Método | Endpoint | Descrição |
| :----- | :------- | :-------- |
| `GET` | `/agenda/public` | Agenda pública da igreja (sem login) |
| `GET` | `/agenda/window` | Ciclos e datas liberadas da agenda |
| `GET` | `/agenda` | Listar eventos da agenda |
| `GET` | `/agenda/:id` | Detalhar evento da agenda |
| `POST` | `/agenda` | Criar evento na agenda |
| `PATCH` | `/agenda/:id` | Editar ou publicar evento |
| `DELETE` | `/agenda/:id` | Cancelar/excluir evento |
| `GET` | `/recurring-events` | Listar eventos recorrentes |
| `GET` | `/recurring-events/:id` | Detalhar evento recorrente |
| `POST` | `/recurring-events` | Criar evento recorrente |
| `POST` | `/recurring-events/:id/apply` | Gerar escalas do período liberado |
| `POST` | `/recurring-events/:id/promote` | Promover evento para global |
| `PATCH` | `/recurring-events/:id` | Editar evento recorrente |
| `DELETE` | `/recurring-events/:id` | Excluir evento recorrente |

### Músicas e Demandas (`/songs`, `/demands`)

| Método | Endpoint | Descrição |
| :----- | :------- | :-------- |
| `GET` | `/songs/upcoming` | Listar próximos cultos do ministério de músicas |
| `GET` | `/songs/catalog/search` | Buscar faixas no Deezer |
| `GET` | `/songs/catalog/lyrics` | Buscar letra (LRCLIB) |
| `GET` | `/songs/catalog/preview/:deezerTrackId` | Obter prévia de áudio de 30s |
| `GET` | `/songs/catalog/track-details` | Sugestão de tom e BPM (Deezer/ReccoBeats) |
| `POST` | `/songs/schedules/:scheduleId/items` | Adicionar música à escala |
| `PUT` | `/songs/schedules/:scheduleId/items/reorder` | Reordenar músicas da escala |
| `PATCH` | `/songs/schedules/:scheduleId/items/:songId` | Editar música da escala |
| `DELETE` | `/songs/schedules/:scheduleId/items/:songId` | Remover música da escala |
| `POST` | `/songs/schedules/:scheduleId/copy-set` | Copiar repertório completo de outra escala |
| `GET` | `/demands` | Listar demandas |
| `GET` | `/demands/candidates` | Listar pessoas elegíveis como responsáveis |
| `GET` | `/demands/:id` | Detalhar demanda |
| `POST` | `/demands` | Criar demanda |
| `PATCH` | `/demands/:id` | Atualizar demanda / status |
| `DELETE` | `/demands/:id` | Excluir demanda |

### Notificações e Google Agenda (`/notifications`, `/google-calendar`)

| Método | Endpoint | Descrição |
| :----- | :------- | :-------- |
| `GET` | `/notifications` | Listar minhas notificações |
| `GET` | `/notifications/urgent` | Listar avisos urgentes |
| `GET` | `/notifications/unread-count` | Contar não lidas |
| `POST` | `/notifications/read-all` | Marcar todas como lidas |
| `PATCH` | `/notifications/:id/read` | Marcar uma como lida |
| `DELETE` | `/notifications` | Limpar todas as notificações |
| `DELETE` | `/notifications/:id` | Apagar uma notificação |
| `GET` | `/notifications/push` | Consultar chave pública VAPID / status |
| `GET` | `/notifications/push/subscription` | Verificar inscrição do dispositivo |
| `PUT` | `/notifications/push/subscription` | Ativar Web Push neste dispositivo |
| `DELETE` | `/notifications/push/subscription` | Desativar Web Push neste dispositivo |
| `POST` | `/notifications/push/test` | Enviar notificação de teste |
| `GET` | `/google-calendar/status` | Consultar status da conexão |
| `POST` | `/google-calendar/auth-url` | Gerar URL OAuth2 + PKCE |
| `GET` | `/google-calendar/callback` | Callback OAuth2 do Google |
| `POST` | `/google-calendar/complete` | Concluir vínculo com Google Agenda |
| `PATCH` | `/google-calendar/sync` | Ativar ou pausar sincronização |
| `DELETE` | `/google-calendar/connection` | Desconectar e revogar tokens |
