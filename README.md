<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/brand/servusLogo.svg">
  <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/brand/servusLogo-dark.svg">
  <img alt="Servus" src="./apps/web/public/brand/servusLogo-dark.svg" width="320">
</picture>

<h3>Escalas, agenda e ministérios da igreja em um só lugar.</h3>

<p>
  Plataforma web instalável (PWA) e API REST para centralizar a operação ministerial de igrejas:
  agenda anual, eventos recorrentes, escalas, confirmações, trocas, demandas, repertório de cultos e integração com o Google Agenda.
</p>

<p>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D24.21-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js >= 24.21">
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white" alt="Express 5">
  <img src="https://img.shields.io/badge/Prisma-7-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma 7">
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16">
  <img src="https://img.shields.io/badge/Turborepo-2-EF4444?style=flat-square&logo=turborepo&logoColor=white" alt="Turborepo">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker">
  <img src="https://img.shields.io/badge/Conventional%20Commits-1.0.0-FE5196?style=flat-square&logo=conventionalcommits&logoColor=white" alt="Conventional Commits">
  <img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="Licença MIT">
</p>

<p>
  <a href="#sobre-o-servus">Sobre</a> •
  <a href="#prévia-da-interface">Prévia</a> •
  <a href="#principais-funcionalidades">Funcionalidades</a> •
  <a href="#papéis-e-hierarquia-de-acesso">Papéis</a> •
  <a href="#stack-tecnológica">Stack</a> •
  <a href="#estrutura-do-monorepo">Arquitetura</a> •
  <a href="#começando">Começando</a> •
  <a href="#variáveis-de-ambiente">Variáveis</a> •
  <a href="#documentação-da-api-openapi--swagger">API &amp; Docs</a> •
  <a href="#como-contribuir">Contribuindo</a>
</p>

</div>

---

## Sobre o Servus

O **Servus** nasceu para substituir planilhas dispersas, mensagens perdidas e retrabalho na coordenação de voluntários e ministérios da igreja.

Em uma única interface responsiva — que também pode ser instalada como aplicativo (**PWA**) no celular ou computador — a liderança planeja a agenda do ano, organiza cultos e eventos recorrentes, monta escalas sem conflitos de disponibilidade, acompanha demandas internas e compartilha o repertório dos cultos, enquanto cada voluntário confirma sua presença e solicita trocas.

---

## Prévia da Interface

<div align="center">

<img src="./docs/images/preview-schedules.png" alt="Escala do mês — Planejamento mensal, distribuição automática e publicação" width="100%">

<p><sub><strong>Escala do mês:</strong> planejamento mensal por ministério, publicação em lote, distribuição automática, controle de rascunhos e exportação.</sub></p>

<br>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/images/preview-agenda.png" alt="Agenda Anual Pública do Servus" width="100%">
      <br>
      <sub><strong>Agenda Anual Pública:</strong> calendário interativo dos eventos da igreja sem necessidade de login.</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/images/preview-login.png" alt="Tela de acesso sem senha com código de credencial" width="100%">
      <br>
      <sub><strong>Acesso por Credencial:</strong> autenticação simples e segura via código individual (<code>SVS-XXXXXXXXXX</code>).</sub>
    </td>
  </tr>
</table>

</div>

---

## Principais Funcionalidades

### Gestão de Escalas Inteligente
- **Ciclo e janela editável automática:** as escalas nascem como **rascunho** (visíveis apenas para gestores) e são liberadas aos voluntários após a publicação. A janela editável vai do momento atual até o **1º domingo do 2º mês seguinte ao ciclo**, abrindo um novo mês sempre que faltam 14 dias para o mês terminar, com limpeza automática de ciclos anteriores.
- **Três modos de preenchimento:**
  - **Manual:** o gestor seleciona diretamente cada participante da escala.
  - **Distribuição automática:** o sistema distribui os membros elegíveis entre várias escalas respeitando disponibilidade semanal, indisponibilidades pontuais e equilíbrio de participação.
  - **Inscrição voluntária (`selfSignup`):** os próprios membros do ministério se inscrevem até preencher a quantidade de vagas definidas (`volunteersNeeded`).
- **Confirmação, check-in e exportação:** confirmação prévia de presença, check-in no dia do culto/evento e geração de arte da escala em **PNG** pronta para compartilhamento.

### Trocas de Escala
- Quando um membro escalado não pode servir, ele solicita a substituição indicando outro membro ativo do mesmo ministério (que ainda não esteja naquela escala) antes do horário de início.
- O substituto recebe o pedido e pode **aceitar** (assumindo a vaga automaticamente) ou **recusar**, permitindo ao solicitante indicar outro colega.

### Disponibilidade e Indisponibilidade
- **Grade semanal:** cada voluntário informa seus turnos disponíveis (manhã, tarde e noite) por dia da semana, além da preferência de culto aos domingos (`08h15`, `10h30`, `18h00`).
- **Bloqueios pontuais:** registro de períodos específicos de ausência com motivo, gerando alertas de conflito ao tentar escalar ou em escalas já existentes.

### Agenda Anual e Eventos Recorrentes
- **Agenda Anual pública e interna:** página pública em `/agenda-anual` (acessível sem login) exibindo os eventos publicados do ano, além da gestão interna com rascunhos e publicação.
- **Conversão automática em escalas:** quando um evento publicado entra na janela de escalas, o sistema cria automaticamente as escalas em rascunho para cada ministério envolvido (com opção de antecipar o horário da escala em 1 hora em relação ao evento).
- **Eventos recorrentes:** criação de cultos e programações periódicas por dia da semana e horários (globais ou vinculados a ministérios específicos).

### Músicas dos Cultos (Repertório & Letras)
- Para ministérios configurados com `hasSongs: true`, a equipe monta o setlist diretamente na escala do culto.
- **Integrações musicais:** busca de faixas no catálogo **Deezer** (com prévia de áudio de 30s), busca automática de letras via **LRCLIB** e consulta de **tom e BPM** sugeridos via **Deezer/ReccoBeats**.
- Qualquer membro ativo da igreja pode consultar os próximos cultos e copiar as letras; a edição do repertório é liberada para gestores do ministério e membros escalados com presença confirmada naquele culto.

### Demandas por Ministério
- Para ministérios configurados com `hasDemands: true`, permite criar e acompanhar tarefas (`Em andamento` / `Concluída`) com descrição, prazo e múltiplos responsáveis.

### Autenticação por Credencial (Sem Senha)
- Acesso simplificado e seguro via **código de credencial** (`SVS-XXXXXXXXXX`), sem necessidade de memorizar senhas.
- Fluxos dedicados para **primeiro acesso** (`PENDING`), **recuperação de acesso** (`RECOVERING`), rotação automática de *refresh tokens* e gerenciamento/encerramento de sessões por dispositivo.

### Integração com Google Agenda
- Conexão OAuth2 individual para cada usuário sincronizar automaticamente suas escalas confirmadas na agenda pessoal do Google, removendo ou atualizando eventos quando há trocas, desmarcações ou cancelamentos.

### Notificações, Web Push e PWA
- **Aplicativo instalável (PWA):** suporte a `Service Worker`, manifesto web e fluxo guiado de *onboarding* para instalação e ativação de alertas.
- **Notificações in-app e Push (VAPID):** alertas em tempo real para mais de 20 eventos do sistema — lembretes 24h antes da escala, aviso à liderança quando há presença não confirmada após o início do evento, pedidos/respostas de troca, abertura de novo ciclo de escalas, lembrete mensal de atualização de disponibilidade, demandas e transferências entre ministérios.

### Relatórios e Operação
- Painel de relatórios com visão analítica de escalas e participação por ministério.
- Documentação interativa **OpenAPI / Swagger** em `/docs` e controle de **modo de manutenção** global.

---

## Papéis e Hierarquia de Acesso

O controle de permissões do Servus é baseado em seis níveis hierárquicos (`Role`), garantindo isolamento e governança entre ministérios:

| Papel (`Role`) | Rótulo na Interface | Escopo e Principais Permissões |
| :--- | :--- | :--- |
| `DEVELOPER` | Desenvolvedor | Acesso técnico total ao sistema, configuração global (`/system/config`) e modo de manutenção. |
| `ADMINISTRATOR` | Administrador | Gestão completa da igreja: todos os ministérios, participantes, credenciais, agenda anual, eventos recorrentes e escalas. |
| `GENERAL_MANAGER` | Líder Geral | Gerencia múltiplos ministérios vinculados a si, participa da gestão compartilhada da Agenda Anual e cria eventos recorrentes dos seus ministérios. |
| `DEPARTMENT_MANAGER` | Gerente do Ministério | Gerencia participantes, credenciais, escalas, demandas e músicas do seu ministério. |
| `SCHEDULER_MANAGER` | Responsável das Escalas | Cria, edita, publica e distribui escalas (manuais, automáticas ou voluntárias) do seu ministério. |
| `VOLUNTEER` | Membro Voluntário | Visualiza escalas publicadas, confirma presença e faz check-in, pede/aceita trocas, informa disponibilidade, se inscreve em escalas voluntárias, visualiza músicas e atua em demandas atribuídas. |

---

## Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Frontend (`apps/web`)** | Next.js 16, React 19, CSS Modules, PWA (Service Worker & Web App Manifest) |
| **Backend (`apps/api`)** | Node.js 24+, Express 5, Prisma 7 (`@prisma/adapter-pg`), Zod 4, `jose` (JWT), `web-push`, Swagger UI |
| **Banco de Dados** | PostgreSQL 16 |
| **Integrações Externas** | Google Calendar API (OAuth2), Deezer API, LRCLIB, ReccoBeats |
| **Monorepo & Infra** | Turborepo, npm workspaces, Docker, Docker Compose, Makefile |
| **Qualidade & Padronização** | Jest 30, Supertest, ESLint 9, Prettier 3, Husky, Commitlint, Commitizen |

---

## Estrutura do Monorepo

```text
ServusApp/
├── apps/
│   ├── api/                        # API REST (Express 5 + Prisma 7 + PostgreSQL)
│   │   ├── prisma/                 # Schema, migrations e seed inicial (Developer & Admin)
│   │   └── src/
│   │       ├── config/             # Banco de dados e validação de variáveis de ambiente
│   │       ├── modules/            # 15 módulos de domínio (rotas, services, policies, testes)
│   │       └── shared/             # Middlewares, segurança, OpenAPI/Swagger, cálculo de ciclos
│   └── web/                        # Aplicação Web & PWA (Next.js 16 + React 19)
│       ├── public/                 # Logos, ícones PWA, ilustrações de onboarding e sw.js
│       └── src/
│           ├── app/                # Rotas públicas ((public)) e autenticadas ((private))
│           ├── components/         # Shell, branding, drawers, toasts e componentes base
│           ├── features/           # Módulos de UI por funcionalidade (agenda, escalas, músicas...)
│           └── lib/                # Cliente HTTP, regras de papéis, tema e utilitários
├── packages/
│   ├── eslint-config/              # Presets compartilhados de ESLint
│   ├── jest-presets/               # Presets compartilhados de Jest
│   ├── logger/                     # Logger isomórfico (@repo/logger)
│   └── ui/                         # Biblioteca interna de componentes React (@repo/ui)
├── docker-compose.yml              # Orquestração dos serviços db, api e web
├── Makefile                        # Atalhos para setup, banco, dev e Docker
├── turbo.json                      # Pipeline de tasks do Turborepo
└── commitlint.config.cjs           # Validação de Conventional Commits
```

### Jobs em Background (API)
Ao iniciar o servidor da API, cinco rotinas automáticas entram em execução periódica:
1. `schedules.cleanup` — remove escalas de ciclos passados fora da janela ativa.
2. `demands.cleanup` — limpa demandas concluídas expiradas.
3. `sessions.cleanup` — remove *refresh tokens* expirados e sessões antigas.
4. `agenda.jobs` — converte eventos publicados da Agenda Anual em escalas rascunho ao entrarem na janela e remove ciclos antigos da agenda.
5. `notifications.jobs` — envia lembretes 24h antes das escalas, alerta líderes sobre presenças não confirmadas, anuncia abertura de ciclos e lembra os membros de atualizar a disponibilidade.

---

## Começando

### Pré-requisitos
- **Node.js** `>= 24.21.0`
- **npm** `^11.19.0`
- **Docker** e **Docker Compose**
- **Make** *(opcional, mas recomendado para usar os atalhos do projeto)*

### 1. Clonar e preparar os arquivos iniciais

```sh
git clone https://github.com/DanVi-Solutions/ServusApp.git
cd ServusApp
make setup
```

O comando `make setup` instala as dependências do monorepo, gera o Prisma Client e cria os arquivos `.env`, `apps/api/.env` e `apps/web/.env` a partir dos respectivos templates (caso ainda não existam).

### 2. Configurar as variáveis de ambiente

Preencha os arquivos gerados com as suas credenciais locais (veja a seção [Variáveis de Ambiente](#variáveis-de-ambiente)):
- `.env` — usuário, senha e nome do banco PostgreSQL local.
- `apps/api/.env` — `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` e `CREDENTIAL_NUMBER_SECRET` (mínimo de 32 caracteres cada).
- `apps/web/.env` — confira `NEXT_PUBLIC_API_HOST` (padrão `http://localhost:3333`).

### 3. Subir o banco, rodar migrações e criar o acesso inicial

```sh
make db-up
make db-migrate
make db-seed
```

> [!IMPORTANT]
> O comando `make db-seed` cria as contas iniciais de **Desenvolvedor** e **Administrador** e **imprime seus códigos de credencial no terminal**. Guarde esses códigos para realizar o primeiro login no sistema.

### 4. Executar em modo de desenvolvimento

```sh
# Sobe o banco (se necessário), a API e o frontend web juntos
make dev

# Ou execute apenas um serviço específico:
make dev APP=api
make dev APP=web
```

Após iniciar, os principais endereços locais estarão disponíveis em:
- **Aplicação Web (PWA):** `http://localhost:3000`
- **Agenda Anual Pública:** `http://localhost:3000/agenda-anual`
- **API REST:** `http://localhost:3333`
- **Documentação Swagger:** `http://localhost:3333/docs`
- **Health Check:** `http://localhost:3333/health`

### Execução completa via Docker (Produção local)

Para construir as imagens e subir `db`, `api` e `web` em containers Docker:

```sh
make up
```

Para acompanhar logs, verificar status ou encerrar os containers:

```sh
make logs   # ou make logs APP=api
make ps
make down
```

---

## Variáveis de Ambiente

### Raiz (`.env`) — Banco Docker local

| Variável | Obrigatória | Descrição |
| :--- | :---: | :--- |
| `POSTGRES_USER` | Sim | Usuário do PostgreSQL no container `servus-db`. |
| `POSTGRES_PASSWORD` | Sim | Senha do PostgreSQL no container `servus-db`. |
| `POSTGRES_DB` | Sim | Nome do banco de dados inicial. |

### API (`apps/api/.env`)

| Variável | Obrigatória | Padrão | Descrição |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Sim | — | String de conexão do PostgreSQL (com pooler, se aplicável). |
| `DIRECT_URL` | Sim | — | String de conexão direta usada pelo Prisma CLI/migrações. |
| `JWT_SECRET` | Sim | — | Chave secreta (mín. 32 caracteres) para assinatura de JWTs. |
| `CREDENTIAL_NUMBER_SECRET` | Sim | — | Chave secreta (mín. 32 caracteres) para proteção dos códigos de credencial. |
| `PORT` | Não | `3333` | Porta HTTP da API. |
| `CORS_ORIGIN` | Não | `http://localhost:3000` | Origens permitidas no CORS (separadas por vírgula). |
| `DOCS_ENABLED` | Não | `true` em dev / `false` em prod | Habilita a interface Swagger em `/docs`. |
| `APP_TIME_ZONE` | Não | `America/Sao_Paulo` | Fuso horário IANA utilizado nos cálculos de ciclos e eventos. |
| `TRUST_PROXY` | Não | `0` | Número de proxies confiáveis (defina `1` atrás de proxy reverso em produção). |
| `SEED_ADMIN_NAME` | Não | `Administrador` | Nome inicial do administrador criado pelo `db:seed`. |
| `SEED_DEVELOPER_NAME` | Não | `Desenvolvedor` | Nome inicial do desenvolvedor criado pelo `db:seed`. |
| `VAPID_PUBLIC_KEY` | Não | — | Chave pública VAPID para Web Push (gere com `make push-keys`). |
| `VAPID_PRIVATE_KEY` | Não | — | Chave privada VAPID para Web Push (gere com `make push-keys`). |
| `VAPID_SUBJECT` | Não | — | Contato VAPID (`mailto:...` ou `https://...`). |
| `GOOGLE_CLIENT_ID` | Não | — | Client ID OAuth2 para integração com Google Agenda. |
| `GOOGLE_CLIENT_SECRET` | Não | — | Client Secret OAuth2 para integração com Google Agenda. |
| `GOOGLE_CALENDAR_TOKEN_SECRET` | Não | fallback em `JWT_SECRET` | Chave dedicada (mín. 32 chars) para criptografar tokens do Google Agenda. |
| `GOOGLE_CALENDAR_REDIRECT_URI` | Não | — | URL de callback OAuth2 (ex.: `http://localhost:3333/google-calendar/callback`). |
| `GOOGLE_CALENDAR_APP_RETURN_URL` | Não | — | URL de retorno no frontend após vincular o Google Agenda. |
| `GOOGLE_CALENDAR_EVENT_DURATION_MINUTES` | Não | `120` | Duração padrão (15 a 480 min) dos eventos criados no Google Agenda. |

> [!TIP]
> Para habilitar notificações push no dispositivo em segundos, execute `make push-keys` e copie as variáveis `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` geradas para `apps/api/.env`.

### Web (`apps/web/.env`)

| Variável | Obrigatória | Padrão | Descrição |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_API_HOST` | Sim | `http://localhost:3333` | URL pública da API consumida pelo navegador (injetada no build do Next.js). |

---

## Documentação da API (OpenAPI / Swagger)

Com a API em execução e `DOCS_ENABLED=true`, acesse **`http://localhost:3333/docs`** para explorar e testar todos os endpoints interativamente.

A API é organizada em **15 módulos**:

| Prefixo | Responsabilidade |
| :--- | :--- |
| `/auth` | Login sem senha com código de credencial (`SVS-XXXXXXXXXX`), refresh e logout |
| `/sessions` | Listagem e revogação de sessões em outros dispositivos |
| `/credentials` | Gestão de participantes, perfis, primeiro acesso e recuperação de credencial |
| `/departments` | Cadastro de ministérios e flags (`hasDemands`, `hasSongs`) |
| `/availabilities` | Grade semanal de disponibilidade e preferência de culto |
| `/unavailabilities` | Registro de indisponibilidades pontuais por período |
| `/recurring-events` | Modelos de eventos recorrentes (globais ou por ministério) |
| `/agenda` | Agenda Anual pública (`/agenda/public`) e gestão interna de eventos |
| `/schedules` | Escalas (manuais, automáticas e voluntárias), confirmação e check-in |
| `/demands` | Tarefas e responsáveis por ministério |
| `/songs` | Repertório de cultos, busca Deezer/LRCLIB/ReccoBeats e letras |
| `/change-requests` | Pedidos de troca e substituição de escalas |
| `/notifications` | Central de notificações e assinaturas Web Push |
| `/google-calendar` | Vinculação OAuth2 e sincronização com Google Agenda |
| `/system` | Status público e modo de manutenção global |

---

## Comandos Úteis

| Comando | Descrição |
| :--- | :--- |
| `make setup` | Instala dependências, cria arquivos `.env` e gera o Prisma Client |
| `make dev` | Inicia API e Web em modo de desenvolvimento (subindo o banco antes) |
| `make up` / `make down` | Constrói e sobe (ou derruba) os containers Docker (`db`, `api`, `web`) |
| `make db-up` | Sobe apenas o container do PostgreSQL |
| `make db-migrate` | Aplica as migrações pendentes no banco de dados |
| `make db-seed` | Executa o seed inicial criando Desenvolvedor e Administrador |
| `make db-studio` | Abre o Prisma Studio para inspeção visual do banco |
| `make push-keys` | Gera um par de chaves VAPID para notificações Web Push |
| `npm run build` | Executa o build de todos os apps/pacotes via Turborepo |
| `npm run test` | Executa a suíte de testes (Jest + Supertest) |
| `npm run lint` | Executa o ESLint em todo o monorepo |
| `npm run format` | Formata arquivos com Prettier |
| `npm run commit` | Assistente interativo (Commitizen) para commits padronizados |

---

## Como Contribuir

Contribuições são muito bem-vindas! Este repositório adota o padrão **[Conventional Commits](https://www.conventionalcommits.org/)** (com validação automática via **Husky** + **Commitlint** e assistente interativo via `npm run commit`).

Para conferir o fluxo completo de branches, padrão de commits, execução de testes e envio de Pull Requests, consulte o **[Guia de Contribuição (`CONTRIBUTING.md`)](./CONTRIBUTING.md)**.

---

## Autores e Licença

Projeto desenvolvido e mantido por:

- **Davi Rodrigues da Rocha** — [github.com/DaviRogs](https://github.com/DaviRogs)
- **Daniel Rodrigues da Rocha** — [github.com/DanielRogs](https://github.com/DanielRogs)

Distribuído sob a **[Licença MIT](./LICENSE)**. Consulte também o **[Código de Conduta](./CODE_OF_CONDUCT.md)** e a **[Política de Segurança](./SECURITY.md)**.
