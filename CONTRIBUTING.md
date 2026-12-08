<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/brand/servusLogo.svg">
  <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/brand/servusLogo-dark.svg">
  <img alt="Servus" src="./apps/web/public/brand/servusLogo-dark.svg" width="320">
</picture>

<h2>Guia de Contribuição</h2>

<p>
  Obrigado pelo interesse em contribuir com o <strong>Servus</strong>! Cada issue reportada, sugestão, melhoria na documentação e Pull Request ajuda a tornar a plataforma mais confiável para toda a comunidade.
</p>

<p>
  <a href="#código-de-conduta-e-cultura">Conduta</a> •
  <a href="#como-contribuir">Como Contribuir</a> •
  <a href="#issues-bugs-melhorias-e-segurança">Issues &amp; Segurança</a> •
  <a href="#ambiente-de-desenvolvimento-local">Ambiente Local</a> •
  <a href="#arquitetura-e-padrões-do-projeto">Arquitetura</a> •
  <a href="#fluxo-de-git-branches-e-commits">Git &amp; Commits</a> •
  <a href="#testes-e-verificações-obrigatórias">Testes</a> •
  <a href="#checklist-e-revisão-de-pull-requests">Pull Requests</a> •
  <a href="#mantenedores">Mantenedores</a>
</p>

</div>

---

## Código de Conduta e Cultura

Este projeto adota o **[Código de Conduta (`CODE_OF_CONDUCT.md`)](./CODE_OF_CONDUCT.md)**. Valorizamos um ambiente colaborativo, respeitoso e transparente. Ao interagir em *issues*, revisões de código ou discussões:

- **Seja respeitoso e acolhedor** com pessoas de diferentes níveis de experiência.
- **Direcione críticas ao código e às decisões técnicas**, nunca às pessoas.
- **Explique o porquê** ao sugerir mudanças em revisões ou propor alterações arquiteturais.
- **Prefira clareza e objetividade**, trazendo contexto suficiente para que outros entendam o problema ou a decisão.

---

## Como Contribuir

Você pode contribuir com o Servus de várias maneiras — nem toda contribuição precisa ser código:

- **Reportar bugs:** identifique falhas de comportamento, regressões ou erros de interface e registre com passos claros de reprodução.
- **Sugerir melhorias:** proponha novas funcionalidades, fluxos mais intuitivos ou otimizações de desempenho.
- **Aprimorar a documentação:** corrija trechos imprecisos, melhore explicações no [`README.md`](./README.md), neste guia ou nas descrições OpenAPI/Swagger da API.
- **Revisar Pull Requests:** teste mudanças propostas, aponte casos de borda e ajude na clareza do código.
- **Enviar código e testes:** implemente correções, funcionalidades e cobertura de testes via *Pull Request*.

---

## Issues: Bugs, Melhorias e Segurança

Antes de abrir uma nova *issue*, pesquise nas *issues* existentes (abertas e fechadas) para verificar se o tema já não está sendo tratado.

### Relato de Bug
Para facilitar a investigação, inclua na descrição:
- **Resumo claro** do problema no título.
- **Passos exatos para reproduzir** o erro.
- **Comportamento esperado vs. comportamento observado**.
- **Contexto do ambiente:** navegador/dispositivo (ou versão do Node/OS), papel do usuário (`Role`) envolvido, logs relevantes e capturas de tela (quando aplicável).

### Proposta de Funcionalidade
Ao sugerir algo novo, procure responder:
- **Qual problema ou dor ministerial** essa mudança resolve?
- **Como você imagina o fluxo funcionando** na prática?
- **Quais papéis e módulos são impactados** (ex.: escalas, agenda anual, demandas, músicas, notificações)?

> [!CAUTION]
> **Vulnerabilidades de Segurança:** nunca abra uma *issue* pública para relatar falhas envolvendo autenticação, códigos de credencial, tokens JWT/OAuth, vazamento de dados ou quebra de permissões (RBAC). Siga as instruções da **[Política de Segurança (`SECURITY.md`)](./SECURITY.md)** para realizar o reporte privado.

---

## Ambiente de Desenvolvimento Local

### Pré-requisitos
- **Node.js** `>= 24.21.0`
- **npm** `^11.19.0`
- **Docker** e **Docker Compose**
- **Make** *(opcional, recomendado)*

### Passo a passo rápido

1. Faça um *fork* do repositório e clone localmente (ou crie uma *branch* se tiver acesso direto):
   ```sh
   git clone https://github.com/DanVi-Solutions/ServusApp.git
   cd ServusApp
   ```
2. Instale dependências, gere o Prisma Client e crie os arquivos `.env` base:
   ```sh
   make setup
   ```
3. Preencha `.env`, `apps/api/.env` e confira `apps/web/.env` conforme a tabela do [`README.md`](./README.md#variáveis-de-ambiente).
4. Suba o PostgreSQL, aplique as migrações e gere as credenciais iniciais:
   ```sh
   make db-up
   make db-migrate
   make db-seed
   ```
5. Inicie o monorepo em modo de desenvolvimento:
   ```sh
   make dev          # API + Web
   make dev APP=api  # Apenas API
   make dev APP=web  # Apenas Web
   ```

> Para detalhes completos sobre variáveis de ambiente, portas e execução via Docker, consulte o [`README.md`](./README.md).

---

## Arquitetura e Padrões do Projeto

Manter a consistência estrutural facilita a revisão e reduz regressões entre módulos.

### Backend (`apps/api`)
Os módulos de domínio ficam em `apps/api/src/modules/<modulo>/` e seguem a separação de responsabilidades:
- `*.routes.js` — definição de rotas usando **`createDocumentedRouter`**, middlewares de rate limit e metadados OpenAPI.
- `*.validation.js` — validação de entrada (`body`, `query`, `params`) com **Zod**.
- `*.responses.js` — schemas de resposta para documentação automática no Swagger (`/docs`).
- `*.controller.js` — adaptação HTTP (requisição/resposta), sem regra de negócio pesada.
- `*.service.js` e `*.policy.js` — regras de negócio e verificação explícita de autorização (RBAC).
- `*.repository.js` — consultas e persistência via Prisma.
- `__tests__/*.test.js` — testes automatizados do módulo.

**Regras importantes no backend:**
- **Documentação Swagger sincronizada:** toda rota nova ou alterada deve usar `createDocumentedRouter` com schemas Zod válidos em `validation` e `responses`.
- **Alterações no banco (`apps/api/prisma/schema.prisma`):** toda mudança no schema deve incluir a respectiva migração (`make db-migrate`) e regeneração do Prisma Client (`npm run db:generate`).
- **Controle de acesso (RBAC):** valide sempre permissões de papel e vínculo de ministério em `*.policy.js` / `*.service.js`.

### Frontend (`apps/web`)
- **Rotas App Router:** separadas entre rotas públicas em `src/app/(public)/` e rotas autenticadas em `src/app/(private)/`.
- **Organização por feature:** mantenha componentes, serviços de API e utilitários agrupados em `src/features/<feature>/` (`components/`, `services/`, `utils/`).
- **Estilização:** utilize **CSS Modules** (`*.module.css`) mantendo compatibilidade com os temas claro e escuro (`data-theme`) e responsividade mobile/PWA.
- **Permissões na UI:** reutilize os helpers centralizados em `apps/web/src/lib/roles.js` em vez de duplicar verificações de `Role` nos componentes.

### Pacotes Compartilhados (`packages/`)
- `@repo/ui` — componentes React compartilhados.
- `@repo/logger` — logger isomórfico.
- `@repo/eslint-config` e `@repo/jest-presets` — configurações compartilhadas de lint e testes.

---

## Fluxo de Git, Branches e Commits

### Branches
1. Atualize sua branch base (`main` ou `developer`, conforme a linha de trabalho combinada na *issue*) antes de começar:
   ```sh
   git checkout main
   git pull origin main
   ```
2. Crie uma *branch* descritiva e focada em uma única entrega:
   ```sh
   git checkout -b feat/filtro-escalas-por-turno
   ```
   Prefixos recomendados: `feat/`, `fix/`, `docs/`, `refactor/`, `test/`, `chore/`.

### Commits (Conventional Commits + Husky)
Este projeto adota **[Conventional Commits](https://www.conventionalcommits.org/)** com validação automática por hooks do **Husky** (`.husky/prepare-commit-msg` e `.husky/commit-msg`) e **Commitlint**.

> [!IMPORTANT]
> **Commits com `git commit -m "..."` são bloqueados pelo hook do projeto.**
> Para commitar corretamente, execute **`git commit`** (sem `-m`) ou **`npm run commit`** para abrir o assistente interativo do **Commitizen**. A mensagem gerada é validada automaticamente pelo Commitlint.

| Tipo | Quando usar | Exemplo |
| :--- | :--- | :--- |
| `feat` | Nova funcionalidade para usuários ou API | `feat(schedules): adiciona filtro por turno` |
| `fix` | Correção de bug | `fix(auth): corrige rotação de refresh token` |
| `docs` | Alterações apenas na documentação | `docs: atualiza guia de contribuição` |
| `refactor` | Reestruturação interna sem mudar comportamento | `refactor(agenda): simplifica cálculo de slots` |
| `test` | Adição ou ajuste de testes | `test(demands): valida conclusão com responsável` |
| `style` | Ajustes visuais, CSS ou formatação sem lógica | `style(availability): ajusta alinhamento da grade` |
| `perf` | Otimização de desempenho | `perf(songs): evita buscas duplicadas no catálogo` |
| `build` | Mudanças de build, Docker ou dependências | `build(docker): otimiza cache de camadas da api` |
| `ci` | Pipelines e automações de CI/CD | `ci: executa lint e testes no pull request` |
| `chore` | Manutenção geral sem impacto em produção | `chore: atualiza comandos do Makefile` |

Procure manter commits pequenos, atômicos e com mensagens claras sobre o que mudou.

---

## Testes e Verificações Obrigatórias

Antes de abrir ou atualizar um *Pull Request*, execute toda a bateria de validação a partir da raiz do repositório:

```sh
# 1. Formatar o código (Prettier)
npm run format

# 2. Verificar regras de estilo e lint (ESLint via Turborepo)
npm run lint

# 3. Executar todos os testes automatizados (Jest + Supertest)
npm run test

# 4. Validar o build completo (API + Web)
npm run build
```

Para rodar rapidamente apenas os testes da API durante o desenvolvimento:

```sh
npm test -w apps/api
```

**Quando escrever testes:**
- Toda correção de bug na API deve vir acompanhada de um teste de regressão sempre que aplicável.
- Novas regras de negócio, políticas de acesso (RBAC), cálculos de ciclo/janela e validações críticas devem ser cobertas em `apps/api/src/modules/<modulo>/__tests__/` ou `apps/api/src/__tests__/`.

---

## Checklist e Revisão de Pull Requests

### Antes de abrir o PR
- [ ] O PR resolve um único problema ou entrega uma funcionalidade bem delimitada.
- [ ] O código segue os padrões de arquitetura de `apps/api` / `apps/web`, sem duplicação de lógica.
- [ ] Novos endpoints possuem validação Zod, `createDocumentedRouter` e responses documentadas.
- [ ] Alterações no `schema.prisma` acompanham sua respectiva *migration*.
- [ ] `npm run format`, `npm run lint`, `npm run test` e `npm run build` passaram localmente.
- [ ] Há descrição clara de **o que mudou**, **por que mudou** e **como testar**.
- [ ] Mudanças visuais no frontend incluem capturas de tela (desktop/mobile ou tema claro/escuro).

### Processo de revisão
1. Um ou mais mantenedores revisarão o código avaliando corretude, segurança, clareza e aderência à arquitetura.
2. Caso sejam solicitados ajustes, responda na discussão e envie novos commits na mesma *branch* (evite reescrever o histórico após o início da revisão, a menos que solicitado).
3. Após aprovação e checagens verdes, o PR será integrado ao repositório.

---

## Mantenedores

Projeto idealizado, desenvolvido e mantido por:

- **Davi Rodrigues da Rocha** — [github.com/DaviRogs](https://github.com/DaviRogs)
- **Daniel Rodrigues da Rocha** — [github.com/DanielRogs](https://github.com/DanielRogs)
