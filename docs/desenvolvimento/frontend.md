# Frontend (Next.js PWA)

A aplicação web (`apps/web`) é construída com **Next.js 16 (App Router)**, **React 19** e **CSS Modules**, funcionando como um **PWA instalável** com temas claro e escuro nativos e design responsivo mobile-first.

---

## Estrutura de diretórios

```text
apps/web/
├── public/
│   ├── brand/                 # Logos SVG (claro, escuro e mark)
│   ├── icons/                 # Ícones PWA (192, 512, maskable, apple-touch, badge)
│   ├── onboarding/            # Ilustrações de boas-vindas
│   └── sw.js                  # Service Worker (PWA e Web Push)
└── src/
    ├── app/
    │   ├── (public)/          # Rotas sem autenticação
    │   │   ├── page.js                # Login por código de credencial
    │   │   ├── agenda-anual/          # Agenda pública da igreja
    │   │   ├── privacidade/           # Política de Privacidade (LGPD)
    │   │   └── termos/                # Termos de Uso
    │   ├── (private)/         # Rotas autenticadas (dentro do PrivateShell)
    │   │   ├── schedule/              # Escalas do mês
    │   │   ├── agenda/                # Gestão da agenda anual
    │   │   ├── availability/          # Disponibilidade e ausências
    │   │   ├── demands/               # Demandas do ministério
    │   │   ├── ministries/            # Gestão de ministérios
    │   │   ├── participants/          # Gestão de participantes e credenciais
    │   │   ├── profile/               # Perfil, sessões, Web Push e Google Agenda
    │   │   ├── recurring-events/      # Eventos recorrentes
    │   │   ├── reports/               # Relatórios de participação
    │   │   ├── settings/              # Configurações do sistema (manutenção)
    │   │   └── songs/                 # Repertório musical
    │   ├── globals.css        # Design tokens (light & dark) e estilos globais
    │   ├── layout.js          # Fontes Outfit + Geist Mono, splash e tema inicial
    │   └── manifest.js        # Web App Manifest do PWA
    ├── components/            # Shell privado, drawers, toasts, skeletons, ícones, marca
    ├── features/              # 17 módulos organizados por funcionalidade
    └── lib/                   # apiClient, roles, sessionStorage, theme, env, helpers
```

---

## Organização por features (`src/features/`)

Cada funcionalidade encapsula seus próprios componentes, estilos, serviços HTTP e utilitários:

```text
src/features/<feature>/
├── components/     # Views, Drawers, Skeletons e arquivos *.module.css
├── services/       # Chamadas tipadas ao apiClient
├── utils/          # Formatadores, datas, exportação PNG, QR Code etc.
└── data/           # Dados auxiliares/mocks de referência
```

Módulos atuais: `agenda`, `auth`, `availability`, `demands`, `exports`, `google-calendar`, `legal`, `ministries`, `notifications`, `onboarding`, `participants`, `profile`, `recurring-events`, `reports`, `schedules`, `settings`, `songs`.

---

## Comunicação com a API (`src/lib/apiClient.js`)

Todas as chamadas HTTP passam por `apiRequest(path, options)`, que centraliza:

- **Injeção automática do `Authorization: Bearer <accessToken>`** a partir da sessão local (`sessionStorage.js`);
- **Refresh automático e deduplicado em `401`:** se várias requisições retornarem `401` ao mesmo tempo, apenas uma chamada `POST /auth/refresh` é disparada (`refreshInFlight`) e as requisições originais são reexecutadas com o novo token;
- **Tratamento global de sessão encerrada e manutenção:** emite eventos para `subscribeUnauthorized` e `subscribeMaintenance` (ao receber `503` com `details.code === "MAINTENANCE_MODE"`), redirecionando o usuário de forma limpa;
- **Normalização de erros:** extrai mensagens amigáveis de validação `422` (`details[0].message`) e status HTTP padrão.

---

## Permissões na interface (`src/lib/roles.js`)

Para decidir quais menus, botões e drawers exibir, o frontend utiliza os helpers centralizados em `src/lib/roles.js` (como `isAdmin`, `hasScheduleManagementRole`, `canManage`, `canEditParticipant`, `canManageScheduleSongs`, `canToggleDemandStatus`).

!!! warning "Segurança em camadas"
    Os helpers de `roles.js` servem **apenas para melhorar a experiência da interface**. Toda regra de permissão deve existir e ser testada também nos arquivos `*.policy.js` / `*.service.js` da API.

---

## Sistema visual, temas e responsividade

- **Fontes:** `Outfit` (`--font-sans`) e `Geist Mono` (`--font-mono`), carregadas via `next/font/google`.
- **Temas claro e escuro:** controlados via atributo `data-theme="light" | "dark"` no `<html>`, inicializados antes da hidratação para evitar *flash* de tema incorreto (`THEME_INIT_SCRIPT` em `layout.js`), com persistência em `localStorage` (`servus_theme_v1`).
- **Estilização:** **CSS Modules** (`*.module.css`) consumindo os tokens semânticos de `globals.css` (`--surface-*`, `--ink-*`, `--border-*`, `--accent*`, `--status-*`).
- **Drawers responsivos:** painéis laterais (`dialog[data-side-drawer="right"]`) se adaptam automaticamente para **bottom sheets** (80% da altura da tela com bordas arredondadas e suporte a arrasto) em smartphones no modo retrato.

!!! note "Atenção à versão do Next.js"
    O projeto utiliza **Next.js 16**. Antes de usar APIs internas ou convenções de roteamento/caching, consulte sempre a documentação local da versão instalada em `apps/web/node_modules/next/dist/docs/`.
