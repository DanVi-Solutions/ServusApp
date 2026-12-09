# Integrações externas

O Servus funciona completamente sem serviços pagos de terceiros. Duas integrações opcionais enriquecem a experiência dos voluntários e podem ser ativadas a qualquer momento: **Web Push** e **Google Agenda**.

---

## 1. Notificações no dispositivo (Web Push / VAPID)

O envio de notificações push usa o padrão aberto **Web Push (VAPID)** diretamente pela biblioteca `web-push` na API, sem precisar de Firebase ou serviços pagos.

### Passo 1: Gere o par de chaves VAPID

Na raiz do repositório, execute:

```sh
make push-keys
```

O comando imprime no terminal um par pronto para copiar:

```env
VAPID_PUBLIC_KEY="B..."
VAPID_PRIVATE_KEY="..."
```

### Passo 2: Configure em `apps/api/.env`

Cole as duas chaves e defina o `VAPID_SUBJECT` (e-mail ou URL HTTPS do responsável técnico):

```env
VAPID_PUBLIC_KEY="sua-chave-publica"
VAPID_PRIVATE_KEY="sua-chave-privada"
VAPID_SUBJECT="mailto:suporte@suaigreja.org"
```

### Passo 3: Reinicie a API e teste

1. Reinicie o serviço `api` (verifique nos logs que o aviso de push desativado desapareceu).
2. No aplicativo (rodando em **HTTPS** ou `localhost`), abra **Perfil → Notificações no dispositivo**, ative e clique em **Enviar notificação de teste**.

!!! warning "Cuidado ao rotacionar chaves VAPID"
    Trocar `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` invalida todas as inscrições de push existentes dos usuários. Gere uma única vez para produção e guarde-as com segurança.

---

## 2. Sincronização com o Google Agenda (OAuth 2.0 + PKCE)

O Servus usa o fluxo **OAuth 2.0 Authorization Code com PKCE (`S256`)**, solicitando apenas o escopo mínimo necessário (`https://www.googleapis.com/auth/calendar.events`, `openid` e `email`).

### Passo 1: Crie um projeto no Google Cloud Console

1. Acesse [console.cloud.google.com](https://console.cloud.google.com) e crie (ou selecione) um projeto.
2. Em **APIs e Serviços → Biblioteca**, busque e ative a **Google Calendar API**.

### Passo 2: Configure a tela de consentimento OAuth

1. Acesse **APIs e Serviços → Tela de permissão OAuth** (ou **Google Auth Platform → Branding / Audience**).
2. Configure o tipo como **Externo**, informe o nome do app (ex.: `Servus — Sua Igreja`), e-mail de suporte e domínios autorizados.
3. Em **Escopos**, adicione:
   - `https://www.googleapis.com/auth/calendar.events`
   - `openid`
   - `email`

!!! info "Modo de teste vs. Produção no Google"
    Enquanto o app no Google Cloud estiver em modo **Testing**, apenas os e-mails adicionados manualmente em *Test users* conseguirão conectar. Para liberar para todos os voluntários da igreja, publique o app na tela de consentimento (e conclua a verificação do Google quando aplicável).

### Passo 3: Crie as credenciais OAuth 2.0

1. Em **APIs e Serviços → Credenciais → Criar credenciais → ID do cliente OAuth**.
2. Escolha **Aplicativo da Web**.
3. Em **URIs de redirecionamento autorizados**, adicione o endereço de callback da sua API:
   - Desenvolvimento local: `http://localhost:3333/google-calendar/callback`
   - Produção: `https://api.suaigreja.org/google-calendar/callback`
4. Copie o **Client ID** e o **Client Secret**.

### Passo 4: Configure em `apps/api/.env`

```env
GOOGLE_CLIENT_ID="seu-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="seu-client-secret"
GOOGLE_CALENDAR_TOKEN_SECRET="gere-uma-chave-aleatoria-com-32-ou-mais-caracteres"
GOOGLE_CALENDAR_REDIRECT_URI="https://api.suaigreja.org/google-calendar/callback"
GOOGLE_CALENDAR_APP_RETURN_URL="https://app.suaigreja.org/profile"
GOOGLE_CALENDAR_EVENT_DURATION_MINUTES=120
```

Reinicie a API e teste a conexão em **Perfil → Google Agenda**.

---

## 3. Catálogo de músicas e letras

As integrações do módulo de **Músicas** funcionam automaticamente sem necessidade de chaves de API:

- **Busca de faixas e prévia de 30s:** API pública do **Deezer**;
- **Letras:** API pública do **LRCLIB**;
- **Sugestão de BPM e tom:** consulta integrada via **Deezer / ReccoBeats**.

Todas as requisições a serviços externos passam pelo backend (`apps/api`) com **rate limit dedicado** (`120 req / 15 min`), protegendo a instância e evitando problemas de CORS no navegador.
