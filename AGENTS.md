# AGENTS.md

Regras persistentes do repositório para agentes de IA. Leia antes de alterar qualquer coisa.

- **Interface, cores, tipografia e componentes:** leia também o [DESIGN.md](./DESIGN.md) antes de criar ou alterar qualquer tela.
- **Frontend:** [apps/web/AGENTS.md](./apps/web/AGENTS.md) contém um aviso gerado pelo `next dev`. Não edite nem remova o bloco dele.
- **Fluxo de contribuição:** [CONTRIBUTING.md](./CONTRIBUTING.md).

## 1. O que é o projeto

O **Servus** é um PWA para igrejas organizarem seus ministérios: escalas, agenda anual, disponibilidade, repertório musical, programação do culto ao vivo, telas de retorno, demandas e relatórios. A liderança monta, e os voluntários confirmam presença, pedem trocas e fazem check-in pelo celular.

O repositório é público, sob a licença PolyForm Noncommercial 1.0.0. Textos de interface, mensagens de erro, logs e documentação são em **português do Brasil**. Identificadores no código são em **inglês**.

### Vocabulário

| Na interface               | No código                                        |
| :------------------------- | :----------------------------------------------- |
| Ministério                 | `Department`                                     |
| Pessoa, participante       | `Credential` (é a conta; não existe `User`)      |
| Código de credencial       | `credentialNumber` (é o login; não existe senha) |
| Escala                     | `Schedule`                                       |
| Subescala                  | `Schedule` com `parentScheduleId`                |
| Participação na escala     | `CredentialSchedule` ("assignment")              |
| Troca                      | `changeStatus` + módulo `change-requests`        |
| Culto modelo               | `RecurringEvent`                                 |
| Agenda anual               | `AgendaEvent`                                    |
| Programação                | `Liturgy`, dividida em `LiturgyBlock`            |
| Execução passada           | `LiturgyRun`                                     |
| Espectador                 | `LiturgyViewer`                                  |
| Tela de retorno            | `ReturnScreen`                                   |
| Disponibilidade / ausência | `Availability` / `Unavailability`                |
| Dispositivo conectado      | `RefreshToken` (cada linha é uma sessão)         |

## 2. Estrutura

Monorepo com npm workspaces e Turborepo. JavaScript puro com ES Modules: **não há TypeScript**.

```text
apps/
├── api/                    API REST · Express 5, Prisma 7, PostgreSQL 16, Zod 4
│   ├── prisma/             schema.prisma, migrations/, seed.js
│   ├── scripts/            verify-build.js (o "build" da API)
│   └── src/
│       ├── server.js       sobe o HTTP e os jobs em segundo plano
│       ├── app.js          middlewares globais
│       ├── routes.js       registra todos os módulos
│       ├── config/         env.js (validado com Zod), database.js
│       ├── modules/        um diretório por domínio
│       └── shared/         auth, audit, docs, errors, http, middlewares, time
└── web/                    PWA · Next.js 16 (App Router), React 19, CSS Modules
    ├── public/             sw.js (somente Web Push), ícones, marca, onboarding
    └── src/
        ├── app/            rotas: (public) e (private); globals.css com os tokens
        ├── components/     layout, ui, brand, splash, ribbons, qr
        ├── features/       um diretório por funcionalidade
        └── lib/            apiClient, roles, rightDrawer, theme, eventStream...
packages/
├── jest-presets/           usado pela API
└── eslint-config/, logger/, ui/   não são usados pelos apps hoje
```

`@repo/ui` contém só um botão de exemplo. Componentes compartilhados de verdade ficam em `apps/web/src/components/`.

## 3. Comandos

Requer npm `>= 11.19`, Docker e Make. **Use Node 26**, como o CI e o contêiner da API: a API usa o `Temporal` global, sem polyfill, embora o `package.json` aceite `>= 24.21`.

```sh
make setup              # dependências, arquivos .env e cliente do Prisma
make db-up              # PostgreSQL em contêiner
make db-migrate         # cria e aplica migrações (prisma migrate dev)
make db-seed            # desenvolvedor, administrador e QR Code de check-in iniciais
make dev                # banco, API (:3333) e web (:3000)
make dev APP=api        # só uma parte: api ou web
make tunnel             # testar em outro dispositivo (PROVIDER=lan para a rede local)
make help               # todos os atalhos
```

Verificação, na raiz:

```sh
npm run lint
npm run test
npm run build
```

Mais rápido, por parte:

```sh
cd apps/api && npx jest src/modules/demands    # um módulo
cd apps/api && npm run lint                    # zero avisos permitidos
cd apps/api && npm run build                   # importa todos os módulos, sem abrir conexão
cd apps/web && npm run lint
```

- Os testes existem na API e no `packages/logger`. **O frontend não tem testes automatizados**: confira mudanças visuais no navegador.
- O CI roda apenas **lint, formatação e build**, e o hook de pre-commit não roda testes. Rode os testes localmente, porque o PR não vai acusar uma falha.
- A documentação da API fica em `http://localhost:3333/docs`. Em produção, vem desligada por padrão.

### Lint e formatação no commit

O hook `.husky/pre-commit` roda o lint-staged **só nos arquivos preparados** (`git add`):

1. `eslint --fix --max-warnings 0` nos arquivos de `apps/api` e `apps/web`;
2. `prettier --write`;
3. o que foi corrigido entra no mesmo commit. Um erro que o ESLint não corrige cancela o commit e devolve os arquivos como estavam.

- Cada app tem seu `lint-staged.config.mjs`, porque o ESLint é configurado por app. O da raiz cobre o restante.
- `.prettierrc.json` define 80 colunas, e 120 em `apps/api`. `.prettierignore` protege arquivos gerados.
- O workflow `Lint` repete no PR as regras do hook: ESLint sem avisos em cada app e `prettier --check` só nos arquivos alterados. Mudou uma regra ou extensão em `lint-staged.config.mjs`, mude também em `.github/workflows/lint.yml`.
- Muitos arquivos antigos ainda não seguem o Prettier e são formatados por inteiro no primeiro commit que os altera. **Não rode `npm run format` na raiz** no meio de outra tarefa: o diff fica enorme.
- Se o commit falhar com `Failed to restore unstaged changes`, há edições não preparadas ao lado das linhas formatadas. Prepare o arquivo inteiro e tente de novo.

## 4. API (`apps/api`)

### Anatomia de um módulo

`src/modules/<modulo>/`, nesta direção de dependência:

`routes → controller → service → policy / repository`

| Arquivo                     | Responsabilidade                                                   |
| :-------------------------- | :----------------------------------------------------------------- |
| `*.routes.js`               | `createDocumentedRouter`: rota, validação, rate limit e OpenAPI    |
| `*.validation.js`           | Entrada com Zod                                                    |
| `*.responses.js`            | Schemas de resposta, usados na documentação                        |
| `*.controller.js`           | Adapta HTTP. Lê `req.auth` e `req.validated`; sem regra de negócio |
| `*.service.js`              | Regra de negócio                                                   |
| `*.policy.js`               | Autorização: `can*` devolve booleano, `assertCan*` lança erro      |
| `*.repository.js`           | Único lugar que importa o Prisma                                   |
| `*.jobs.js`, `*.cleanup.js` | Tarefas periódicas, iniciadas em `server.js`                       |
| `__tests__/`                | Testes do módulo                                                   |

Módulo novo: exporte o router e registre-o em `src/routes.js`.

- **WhatsApp (`src/modules/whatsapp/`):** usa a Meta Cloud API com 12 templates nomeados (`servus_*`, 10 chaves em `WhatsAppEventKey`; o lembrete 24h usa a chave única `SCHEDULE_REMINDER` com template próprio para presença pendente ou confirmada). Hierarquia estrita: `DEVELOPER` controla apenas travas técnicas e tarifa unitária de referência (`unitCostCents`), sem permissão para alterar o limite mensal ou a política da igreja; `ADMINISTRATOR` (checagem estrita, sem `DEVELOPER`) altera o limite mensal em R$ (`monthlyBudgetCents`), aplica toggles globais em `"Todos os ministérios"` (sincronizando todos) e também pode configurar cada ministério individualmente; `GENERAL_MANAGER` acessa `/settings` para configurar os próprios ministérios (`DEPARTMENT_MANAGER` recebe `403`); membros e administradores podem silenciar seus próprios avisos em **Meu perfil** (`whatsappNotificationsEnabled`; telefone é opcional para `ADMINISTRATOR` e proibido para `DEVELOPER`). Nos avisos de liderança (`ASSIGNMENT_DECLINED` e `UNAVAILABILITY_CONFLICT`), o WhatsApp segue prioridade estrita por papel (`SCHEDULER_MANAGER → DEPARTMENT_MANAGER → GENERAL_MANAGER → ADMINISTRATOR`), excluindo apenas o autor (`except`) e nunca `DEVELOPER`: havendo ao menos uma pessoa no papel prioritário, o envio não escala para o próximo nível mesmo se ela estiver sem telefone ou com WhatsApp desativado. Relatórios: `ADMINISTRATOR` vê as sub-abas `WhatsApp e gastos` (padrão, com atalho para ajustar o limite em `/settings`) e `Ministérios e escalas`; `DEVELOPER` vê apenas `WhatsApp e gastos` (somente leitura) e recebe `403` em `GET /reports`.

### Convenções

- **Fábricas com injeção.** Serviços e controllers são `createXService({ repository, notifier, now, audit } = {})`, com uma instância padrão exportada. Relógio, repositório e efeitos externos entram por parâmetro.
- **Rotas exigem autenticação e status `ACTIVE` por padrão.** Para abrir uma rota, declare `auth: false` e aplique um rate limit em `before`.
- **Erros:** lance `AppError.<tipo>("mensagem em português")`. O corpo é `{ error, details? }`. Use `details.code` quando o frontend precisar distinguir o caso.
- **Conflitos no banco:** traduza `P2002` com `isUniqueViolationOn`, em vez de confiar só em uma consulta prévia.
- **Notificações:** passe pelo `notifier`, com textos em `notifications.messages.js`. Uma falha de envio nunca derruba a operação principal. Quando uma ação envolve várias escalas, envie **um aviso por pessoa** com `onePerPerson` (`notifications.scheduleGroups.js`): as escalas ficam em `NotificationSchedule`, o push mostra as que cabem e o sininho lista todas com os dados atuais.
- **Auditoria:** eventos sensíveis usam `auditLog.record`. Nunca registre códigos, tokens ou segredos.
- **Variável de ambiente nova:** valide em `config/env.js` e inclua em `.env.example`.

### Datas e fuso

- Persista instantes em `timestamptz` e converta com os utilitários de `src/shared/time/`, que respeitam `APP_TIME_ZONE`.
- Não calcule dia, mês ou dia da semana com `Date.getDay()` e similares: o servidor pode estar em outro fuso.
- No frontend, use `features/schedules/utils/scheduleDates.js`.

### Banco e migrações

- Toda mudança em `schema.prisma` vem com a migração correspondente. **Nunca edite uma migração já existente.**
- Modelos em `PascalCase`, tabelas e colunas em `snake_case` via `@map`/`@@map`, IDs `uuid(7)`.
- **Toda tabela nova precisa de `ENABLE ROW LEVEL SECURITY` na própria migração.** O Prisma não gera essa linha, e `src/__tests__/row-level-security.test.js` falha sem ela.
- Existem `CHECK` e índices únicos parciais escritos à mão no SQL, que o schema não mostra: formato do código, coerência entre status e código, um único ministério de músicas e um único de programação. Procure em `prisma/migrations` antes de mudar essas colunas.
- `DATABASE_URL` é a conexão da aplicação; `DIRECT_URL`, a das migrações.

### Testes

- São unitários, com repositórios em memória. Não exigem banco.
- Defina as variáveis de teste com `process.env.X ??=` **antes** de carregar módulos que dependem de `env.js`, e carregue-os com `require`.
- Correção de bug e regra nova de negócio ou permissão pedem teste. Controle o tempo com `now`.

## 5. Papéis e permissões

| Papel                | Na interface            | Ministérios  | Alcance resumido                                    |
| :------------------- | :---------------------- | :----------- | :-------------------------------------------------- |
| `DEVELOPER`          | Desenvolvedor           | nenhum       | Tudo; modo de manutenção; invisível para os demais  |
| `ADMINISTRATOR`      | Administrador           | nenhum       | Tudo, exceto funções de desenvolvedor               |
| `GENERAL_MANAGER`    | Líder Geral             | um ou mais   | Seus ministérios, agenda anual e cultos modelo      |
| `DEPARTMENT_MANAGER` | Gerente do Ministério   | exatamente 1 | Pessoas, escalas e demandas do ministério           |
| `SCHEDULER_MANAGER`  | Responsável das Escalas | exatamente 1 | Escalas e relatórios do ministério                  |
| `VOLUNTEER`          | Membro Voluntário       | exatamente 1 | A própria participação; cria demandas no ministério |

- **A API é quem autoriza.** O frontend repete as regras em `apps/web/src/lib/roles.js` só para esconder ações. Mudou uma regra, mude nos dois lados.
- `isAdmin` inclui `DEVELOPER`.
- **O papel é único e global por credencial.** Papéis por ministério foram construídos e descartados por decisão de produto. Não reintroduza sem pedido.
- Alguns acessos dependem de opções do ministério, e não do papel: `hasDemands`, `hasSongs`, `hasLiturgy`, `hasReturnScreens`.

## 6. Regras de negócio que é fácil quebrar

**Escalas**

- Uma pessoa não pode ter escalas sobrepostas. A duração padrão é de 100 minutos (`1h40`).
- Só se mexe em escalas dentro da janela de `scheduleWindow.js`. O próximo mês é liberado nos últimos 14 dias do mês atual, e a janela vai até o primeiro domingo do mês seguinte ao liberado.
- Escalas de ciclos anteriores são **apagadas** por um job. Antes disso, os números vão para `MonthlyReportSnapshot`, guardado por 12 meses.
- Confirmação e check-in vão até `23:59` do último dia. O check-in abre 10 minutos antes do início.
- A subescala precisa caber no período da escala principal.
- A data de uma escala vinda da agenda só muda pela agenda.
- A distribuição automática começa pelas escalas com menos candidatos e evita conflito com o culto preferido e repetição no mesmo dia. Os empates são sorteados por um `seed`: a confirmação reenvia o da prévia, e "Redistribuir" usa `differentFromSeed` para trazer outra combinação.

**Agenda anual**

- O ciclo vai de 1º de janeiro ao primeiro domingo de janeiro seguinte. O próximo ano é liberado nos últimos 14 dias de novembro.
- Um job a cada 5 minutos cria as escalas dos ministérios indicados, aplicando a antecedência (`leadMinutes`) de cada um.
- Quando a escala criada pela agenda se sobrepõe a uma escala manual do mesmo ministério, nasce um `AgendaScheduleConflict`. A liderança decide: **unir** passa pessoas, músicas e subescalas para a escala da agenda, que mantém nome, descrição e horário, e apaga a manual; **manter as duas** só encerra o aviso daquele par, e os outros conflitos da mesma escala continuam. Criar uma escala manual por cima de uma da agenda não gera aviso, nem editar só nome, descrição ou local do evento: os conflitos só são procurados de novo quando mudam data, horário, antecedência ou ministérios. O conflito só vale enquanto as escalas se sobrepõem; a união é recusada se uma subescala ficar fora do período da agenda, e quem já tem outra escala no mesmo horário sai da escala unida.
- Publicar em lote usa `POST /agenda/publish`: cada responsável recebe um único aviso, com o total de escalas. Não publique em laço com `PATCH`, que avisa a cada evento.

**Programação e telas de retorno**

- O tempo é calculado a partir de `blockStartedAt` e `blockElapsedSeconds`; não se grava o cronômetro a cada segundo. O cliente corrige o relógio com `serverNow`.
- Comandos ao vivo usam `expectedRevision` para detectar dois controladores ao mesmo tempo. Preserve essa checagem.
- Reservar uma tela passa por `withScreenLock`, para não haver duas programações no mesmo horário.
- A programação e o histórico dela são apagados cerca de 30 minutos após o término.
- A tela pública não recebe o responsável nem as observações dos blocos (`toScreenFeed`). Mantenha assim.
- O token da tela pública é o próprio acesso. Não o exponha em logs.

**Acesso**

- Token de acesso de 15 minutos e token de renovação de 30 dias, com rotação e detecção de reuso.
- Limite de 4 dispositivos, exceto para administradores. "Meus dispositivos" só funciona no celular principal.
- O código de credencial é guardado como HMAC. A versão legível só existe cifrada, enquanto o status é `PENDING` ou `RECOVERING`.

**Demandas:** só podem ser concluídas com pelo menos um responsável e somem 15 dias após a conclusão.

### Uma única instância da API

Assinantes de SSE (`liturgy.events.js`), avanço automático, jobs e rate limit vivem **na memória do processo**. Rodar mais de uma réplica quebra o tempo real e duplica jobs. Escalar exige antes um barramento externo.

## 7. Frontend (`apps/web`)

- **Next.js 16 difere do que você provavelmente conhece.** Consulte `node_modules/next/dist/docs/` antes de usar uma API do framework. `cacheComponents` está ligado, e as páginas dinâmicas exportam `instant = false`.
- **Páginas são finas:** `app/**/page.js` define `metadata` e renderiza a `View` da feature. Use `Suspense` quando a tela ler parâmetros da URL.
- **Feature:** `features/<nome>/` com `components/`, `services/`, `utils/` e, se preciso, `hooks/`.
- **Requisições:** sempre por `apiRequest` (`lib/apiClient.js`), dentro de um `services/*.js`. Ele devolve `{ ok, status, data, error, details }`, **não lança erro**, e já renova a sessão. Verifique `ok`.
- **Estado global:** `usePrivateWorkspace()`. Não há biblioteca de estado. Depois de gravar, chame o `notify*Changed()` correspondente para as outras telas e abas se atualizarem.
- **Sincronização:** consulta periódica a cada 20 segundos, foco da janela e `BroadcastChannel`. Tempo real por SSE só em programação e telas de retorno, via `lib/eventStream.js`, que usa `fetch` para enviar o cabeçalho de autenticação.
- **Rota privada nova:** crie a página, adicione em `NAV_ITEMS` e no filtro de visibilidade de `PrivateShell.jsx`, e em `PRIVATE_ROUTE_PREFIXES` de `lib/brandSplash.js`.
- **Gaveta nova:** registre em `WorkspaceRightDrawerHost.jsx` e abra com `openWorkspaceDrawer`. Os detalhes estão no DESIGN.md.
- **Origem externa nova** (imagem, áudio, API): ajuste a CSP em `next.config.mjs` e cite o serviço na Política de Privacidade.
- **Política de Privacidade e Termos de Uso** (`features/legal/`): descrevem o comportamento real do app. Atualize-os, com o `updatedAt`, quando mudar dado pessoal coletado, quem o vê, prazo de retenção, uso da câmera, serviço externo, página pública ou regra de exclusão de conta.
- `NEXT_PUBLIC_API_HOST` e `NEXT_PUBLIC_SITE_URL` são embutidas no build. Mudar o valor exige novo build.
- **Endereço do site:** use sempre `SITE_URL` (`lib/siteUrl.js`), nunca um domínio escrito na tela. Sem `NEXT_PUBLIC_SITE_URL`, vale o domínio de produção.
- O service worker cuida apenas de notificações: **não há modo offline**.
- `features/*/data/mock*.js` são restos do protótipo. Não use em código novo. Só `mockScheduleData.js` ainda é importado, como valor inicial do contexto.
- Há dois `useSortableList` diferentes: o de `lib/` atende às escalas, e o de `features/liturgy/hooks/`, à programação.

## 8. Estilo de código

- **Sem comentários que explicam o que o código faz.** Renomeie ou extraia uma função. Mantenha os gerados por ferramentas (`-- CreateTable`) e os marcadores já existentes.
- Funções pequenas, com nomes que descrevem a regra (`assertCanDeleteSchedule`, `isInsideWindow`).
- Constantes nomeadas para tempos e limites, com a unidade no nome quando houver dúvida.
- Prefira o que já existe a uma dependência nova. O web tem apenas `next`, `react`, `react-dom` e `jsqr`; ícones, QR Code, arraste e exportação em PNG são próprios.

## 9. Git

- Branches: `feat/`, `fix/`, `hotfix/`, `docs/`, `refactor/`, `test/`, `chore/`.
- A `main` só recebe PRs de `develop`, de `hotfix/*` ou do release-please.
- Commits em Conventional Commits, com descrição em português: `fix(auth): corrige rotação de refresh token`.
- O pre-commit recusa commits direto na `main` e corrige e valida os arquivos preparados (seção 3). Se for recusado, crie uma branch com `git switch -c`.
- **O hook bloqueia `git commit -m`** e abre o assistente do Commitizen, que exige terminal interativo. Se não puder usá-lo, entregue a mensagem pronta para a pessoa. Não contorne com `--no-verify`.
- `feat` e `fix` vão para o changelog público. Escreva pensando em quem usa o app.
- Não edite versão, `CHANGELOG.md` nem `.release-please-manifest.json` como parte de outra mudança: o release-please cuida disso.
- Só faça commit, push ou PR quando pedirem.

## 10. O que evitar

- Ler, exibir ou versionar arquivos `.env` e `dev.txt`.
- Rodar comandos do Prisma ou o seed sem saber para qual banco apontam. `prisma.config.js` carrega `apps/api/.env`, que pode ser um banco com dados reais. Para testes, defina `DIRECT_URL` e `DATABASE_URL` explicitamente e confira antes.
- Encerrar processos por nome, como `pkill node` ou `pkill -f server.js`: a pessoa pode estar com o `make dev` aberto. Encerre só os PIDs que você iniciou.
- Subir um segundo `next dev` em `apps/web`: o Next recusa duas instâncias na mesma pasta.
- Colocar regra de permissão só no frontend.
- Importar o Prisma fora de um `*.repository.js`.
- Descrever vulnerabilidades em issues, commits ou documentação. Siga o [SECURITY.md](./SECURITY.md).

## 11. Antes de entregar

- [ ] Lint e testes passam; o build passa se a mudança puder afetá-lo.
- [ ] Rota nova tem validação, respostas documentadas e autorização na API.
- [ ] Regra de permissão alterada na API e em `lib/roles.js`.
- [ ] Mudança no schema tem migração, com RLS nas tabelas novas.
- [ ] Mudança visual conferida nos temas claro e escuro, no celular e no computador, e contra o DESIGN.md.
- [ ] Política de Privacidade e Termos continuam verdadeiros.
- [ ] Este arquivo ou o DESIGN.md foi atualizado, se a mudança invalidou algo escrito neles.
