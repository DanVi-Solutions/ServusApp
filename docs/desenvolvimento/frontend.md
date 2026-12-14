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
    │   │   ├── devices/               # Meus dispositivos, celular principal e QR login
    │   │   ├── ministries/            # Gestão de ministérios
    │   │   ├── participants/          # Gestão de participantes e credenciais
    │   │   ├── profile/               # Perfil, aparência, telefone, Web Push e exclusão de conta
    │   │   ├── recurring-events/      # Eventos recorrentes
    │   │   ├── reports/               # Relatórios de participação
    │   │   ├── settings/              # QR Code de check-in (Líder Geral+); manutenção e sessões globais (Dev)
    │   │   └── songs/                 # Repertório musical
    │   ├── globals.css        # Design tokens (light & dark) e estilos globais
    │   ├── layout.js          # Fontes Outfit + Geist Mono, splash e tema inicial
    │   └── manifest.js        # Web App Manifest do PWA
    ├── components/            # Shell privado (WorkspaceRightDrawerHost), qr/ (leitor de QR Code), ui/ (ActionDialog, FormDrawer, SaveButton, icons)
    ├── features/              # 17 módulos organizados por funcionalidade
    └── lib/                   # apiClient, roles, deviceCamera, qrCode, successCelebration, sessionStorage, theme, env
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

Módulos atuais: `agenda`, `auth`, `availability`, `demands`, `devices`, `exports`, `legal`, `ministries`, `notifications`, `onboarding`, `participants`, `profile`, `recurring-events`, `reports`, `schedules`, `settings`, `songs`.

- **`src/components/qr/`:** abriga o componente compartilhado `QrScannerSheet`, `ScannerIllustration` e o hook `useQrScanner`, reutilizados tanto no check-in por QR Code (`CheckInScannerModal`) quanto na aprovação de login por QR Code (`DevicesView`).
- **`src/components/ui/`:** reúne os padrões visuais compartilhados da nova interface, incluindo `ActionDialog`, `SaveButton`, `QuickActions`, `PageHeader`, `FormDrawer.module.css` (gavetas de criação/edição padronizadas nos módulos de escalas, agenda, participantes, ministérios, cultos modelo e demandas) e ícones de multi-escala em `icons.jsx`.
- **Relatórios reais (`src/features/reports/`):** consome o endpoint `/reports` diretamente da API (sem dados mockados), exibindo métricas da liderança e histórico de 12 meses.

---

## Comunicação com a API (`src/lib/apiClient.js`)

Todas as chamadas HTTP passam por `apiRequest(path, options)`, que centraliza:

- **Injeção automática do `Authorization: Bearer <accessToken>`** a partir da sessão local (`sessionStorage.js`);
- **Refresh automático e deduplicado em `401`:** se várias requisições retornarem `401` ao mesmo tempo, apenas uma chamada `POST /auth/refresh` é disparada (`refreshInFlight`) e as requisições originais são reexecutadas com o novo token;
- **Tratamento global de sessão encerrada e manutenção:** emite eventos para `subscribeUnauthorized` e `subscribeMaintenance` (ao receber `503` com `details.code === "MAINTENANCE_MODE"`), redirecionando o usuário de forma limpa;
- **Normalização de erros:** extrai mensagens amigáveis de validação `422` (`details[0].message`) e status HTTP padrão.

---

## Permissões na interface (`src/lib/roles.js`)

Para decidir quais menus, botões e drawers exibir, o frontend utiliza os helpers centralizados em `src/lib/roles.js` (como `isAdmin`, `canAccessSettings`, `canRotateCheckInQr`, `hasScheduleManagementRole`, `canManage`, `canEditParticipant`, `canAssignMemberToSchedule` — permitindo que Administradores e Desenvolvedores também escalem um `GENERAL_MANAGER` —, `canManageScheduleSongs` e `canToggleDemandStatus`).

!!! warning "Segurança em camadas"
    Os helpers de `roles.js` servem **apenas para melhorar a experiência da interface**. Toda regra de permissão deve existir e ser testada também nos arquivos `*.policy.js` / `*.service.js` da API.

---

## Leitura e geração de QR Code no navegador

- **Leitura com câmera (`useQrScanner`):** utiliza a API nativa `BarcodeDetector` (quando suportada pelo navegador) com fallback automático para **`jsqr` (`^1.4.0`)**, processando frames em canvas local sem enviar imagens ao servidor.
- **Permissão e contexto seguro:** requer HTTPS (ou `localhost`) e o header `Permissions-Policy: camera=(self)` configurado em `apps/web/next.config.mjs`. Dispositivos desktop são bloqueados na interface de leitura para evitar check-in remoto (`src/lib/deviceCamera.js`).
- **Geração de QR Codes (`src/lib/qrCode.js`):** renderiza matrizes QR diretamente em SVG/Canvas tanto para o login no desktop (`QrLoginPanel`) quanto para visualização e exportação em PNG do cartaz oficial de check-in (`exportCheckInQrPoster.js`).

---

## Sistema visual, temas e responsividade

- **Fontes:** `Outfit` (`--font-sans`) e `Geist Mono` (`--font-mono`), carregadas via `next/font/google`.
- **Temas claro e escuro:** controlados via atributo `data-theme="light" | "dark"` no `<html>`, inicializados antes da hidratação para evitar *flash* de tema incorreto (`THEME_INIT_SCRIPT` em `layout.js`), com persistência em `localStorage` (`servus_theme_v1`). A paleta clara utiliza tokens neutros frios/slate em `globals.css` (`--surface-light: #eef2f8`, `--ink-primary: #111827`).
- **Estilização:** **CSS Modules** (`*.module.css`) consumindo os tokens semânticos de `globals.css` (`--surface-*`, `--ink-*`, `--border-*`, `--accent*`, `--status-*`).
- **Drawers responsivos e microinterações:** painéis laterais (`dialog[data-side-drawer="right"]`) se adaptam automaticamente para **bottom sheets** (`88dvh` de altura no retrato com gesto de arraste sincronizado com o backdrop). Cards de escala incluem expansão da equipe com **View Transitions API** (`ScheduleTeam.jsx`), e salvamentos/check-ins contam com animações de conclusão em `src/lib/successCelebration.js` (respeitando `prefers-reduced-motion`).

!!! note "Atenção à versão do Next.js"
    O projeto utiliza **Next.js 16**. Antes de usar APIs internas ou convenções de roteamento/caching, consulte sempre a documentação local da versão instalada em `apps/web/node_modules/next/dist/docs/`.
