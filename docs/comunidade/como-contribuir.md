# Como contribuir

Contribuições são muito bem-vindas no **Servus** — seja com correções de bugs, melhorias de código, documentação, testes ou relatos detalhados de problemas.

---

## Antes de começar

- Todas as interações seguem o **Código de Conduta** do repositório (`CODE_OF_CONDUCT.md`).
- Para mudanças grandes (novas funcionalidades, alterações de arquitetura ou no banco de dados), **abra uma issue antes** para alinhar a proposta com os mantenedores.
- Para ter um Pull Request integrado, é necessário assinar uma única vez o **Acordo de Licença de Contribuidor (CLA)** diretamente no PR (via **CLA Assistant**).
- **Vulnerabilidades de segurança nunca devem ser abertas em issues públicas** — veja a [Política de Segurança](seguranca.md).

---

## Padrões de código e arquitetura

### API (`apps/api`)
- Siga a divisão modular (`*.routes.js`, `*.validation.js`, `*.responses.js`, `*.controller.js`, `*.service.js`, `*.policy.js`, `*.repository.js`).
- Toda rota nova ou alterada precisa ter schemas **Zod** de entrada e resposta para manter o OpenAPI (`/docs`) atualizado.
- Toda alteração em `apps/api/prisma/schema.prisma` precisa vir acompanhada da migração correspondente (`make db-migrate`).
- Permissões de papel e ministério devem ser aplicadas sempre em `*.policy.js` ou `*.service.js`.

### Frontend (`apps/web`)
- Organize componentes, serviços e estilos por funcionalidade em `src/features/<feature>/`.
- Utilize **CSS Modules** (`*.module.css`) preservando os temas **claro e escuro** e a responsividade mobile.
- Use os helpers de `src/lib/roles.js` para controle de exibição na interface.

---

## Branches e commits

Crie sua branch a partir da base combinada (`develop` ou `main`) usando um prefixo descritivo:

```text
feat/   fix/   hotfix/   docs/   refactor/   test/   chore/
```

Exemplo:
```sh
git checkout -b feat/filtro-escalas-por-turno
```

### Conventional Commits + Commitizen

O projeto valida todas as mensagens de commit com **Commitlint** via hooks do **Husky**.

!!! warning "Hook bloqueia `git commit -m`"
    No repositório do código (`ServusApp`), o hook bloqueia `git commit -m "..."`. Use **`git commit`** (sem `-m`) ou **`npm run commit`** para abrir o assistente interativo do **Commitizen**.

| Tipo | Quando usar | Exemplo |
| :--- | :---------- | :------ |
| `feat` | Nova funcionalidade | `feat(schedules): adiciona filtro por turno` |
| `fix` | Correção de bug | `fix(auth): corrige rotação de refresh token` |
| `docs` | Documentação | `docs: atualiza guia de contribuição` |
| `refactor` | Refatoração sem mudança de comportamento | `refactor(agenda): simplifica cálculo de slots` |
| `test` | Adição ou ajuste de testes | `test(demands): valida conclusão com responsável` |
| `style` | CSS ou formatação, sem lógica | `style(availability): ajusta alinhamento da grade` |
| `perf` | Melhoria de desempenho | `perf(songs): evita buscas duplicadas no catálogo` |
| `build` / `ci` / `chore` | Build, pipelines ou manutenção | `ci: executa lint no pull request` |

---

## Checklist antes de abrir o Pull Request

Execute na raiz do repositório:

```sh
npm run format
npm run lint
npm run test
npm run build
```

Todo PR para `develop` ou `main` passa automaticamente pelos checks de **lint** e **build** no GitHub Actions. Além disso, o workflow **Guard Main Branch** (`.github/workflows/guard-main-branch.yml`) bloqueia Pull Requests diretos na `main` vindos de forks ou de qualquer branch diferente de `develop` ou `hotfix/*` (com exceção dos PRs automáticos do `release-please` abertos por `servusapp-bot[bot]`).

- [x] O PR resolve um único problema ou entrega uma única funcionalidade.
- [x] A descrição explica **o que mudou**, **por que mudou** e **como testar**.
- [x] Correções na API incluem teste de regressão, quando aplicável.
- [x] Novas regras de negócio e permissão possuem testes.
- [x] Alterações no `schema.prisma` incluem a migração.
- [x] Mudanças visuais incluem capturas de tela (mobile e desktop).

---

## Releases e versionamento

O Servus segue **Versionamento Semântico (SemVer)** automatizado pelo **release-please** a partir dos commits:

1. Mudanças são integradas na `develop`;
2. Mantenedores integram `develop` → `main` com **merge commit** (exigido pelo `Guard Main Branch`);
3. O `release-please` abre/atualiza o PR de release (`chore: release X.Y.Z`) atualizando versão e `CHANGELOG.md`;
4. Ao integrar esse PR, a tag e a Release no GitHub são publicadas automaticamente.

---

## Mantenedores

- **Daniel Rodrigues da Rocha** · [@DanielRogs](https://github.com/DanielRogs)
- **Davi Rodrigues da Rocha** · [@DaviRogs](https://github.com/DaviRogs)
