# Integrações externas

O Servus funciona completamente sem serviços pagos de terceiros. Além da integração automática com o catálogo musical, você pode ativar notificações nativas no dispositivo via **Web Push (VAPID)**.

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

## 2. Catálogo de músicas e letras

As integrações do módulo de **Músicas** funcionam automaticamente sem necessidade de chaves de API:

- **Busca de faixas e prévia de 30s:** API pública do **Deezer**;
- **Letras:** API pública do **LRCLIB**;
- **Sugestão de BPM e tom:** consulta integrada via **Deezer / ReccoBeats**.

Todas as requisições a serviços externos passam pelo backend (`apps/api`) com **rate limit dedicado** (`120 req / 15 min`), protegendo a instância e evitando problemas de CORS no navegador.
