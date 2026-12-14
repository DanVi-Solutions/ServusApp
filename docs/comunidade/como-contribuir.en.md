# How to Contribute

Contributions are very welcome in **Servus** — whether bug fixes, code improvements, documentation, tests, or detailed issue reports.

---

## Before You Start

- All interactions follow the repository's **Code of Conduct** (`CODE_OF_CONDUCT.md`).
- For major changes (new features, architectural changes, or database schema updates), **open an issue first** to align the proposal with the maintainers.
- To get a Pull Request merged, you need to sign the **Contributor License Agreement (CLA)** once directly on the PR (via **CLA Assistant**).
- **Security vulnerabilities must never be opened in public issues** — see the [Security Policy](seguranca.md).

---

## Code & Architecture Standards

### API (`apps/api`)
- Follow the modular file structure (`*.routes.js`, `*.validation.js`, `*.responses.js`, `*.controller.js`, `*.service.js`, `*.policy.js`, `*.repository.js`).
- Every new or modified route must include **Zod** request and response schemas to keep OpenAPI (`/docs`) up to date.
- Every change to `apps/api/prisma/schema.prisma` must be accompanied by the corresponding migration (`make db-migrate`).
- Role and ministry permissions must always be enforced in `*.policy.js` or `*.service.js`.

### Frontend (`apps/web`)
- Organize components, services, and styles by feature in `src/features/<feature>/`.
- Use **CSS Modules** (`*.module.css`) while preserving **light and dark** themes and mobile responsiveness.
- Use the helpers in `src/lib/roles.js` for UI visibility controls.

---

## Branches & Commits

Create your branch from the appropriate base branch (`develop` or `main`) using a descriptive prefix:

```text
feat/   fix/   hotfix/   docs/   refactor/   test/   chore/
```

Example:
```sh
git checkout -b feat/filtro-escalas-por-turno
```

### Conventional Commits + Commitizen

The project validates all commit messages with **Commitlint** via **Husky** hooks.

!!! warning "Hook blocks `git commit -m`"
    In the application repository (`ServusApp`), the hook blocks `git commit -m "..."`. Use **`git commit`** (without `-m`) or **`npm run commit`** to launch the interactive **Commitizen** prompt.

| Type | When to use | Example |
| :--- | :---------- | :------ |
| `feat` | New feature | `feat(schedules): adiciona filtro por turno` |
| `fix` | Bug fix | `fix(auth): corrige rotação de refresh token` |
| `docs` | Documentation | `docs: atualiza guia de contribuição` |
| `refactor` | Refactoring without behavior changes | `refactor(agenda): simplifica cálculo de slots` |
| `test` | Adding or updating tests | `test(demands): valida conclusão com responsável` |
| `style` | CSS or formatting, no logic changes | `style(availability): ajusta alinhamento da grade` |
| `perf` | Performance improvement | `perf(songs): evita buscas duplicadas no catálogo` |
| `build` / `ci` / `chore` | Build, pipelines, or maintenance | `ci: executa lint no pull request` |

---

## Pre-PR Checklist

Run from the repository root:

```sh
npm run format
npm run lint
npm run test
npm run build
```

Every PR to `develop` or `main` automatically runs **lint** and **build** checks in GitHub Actions. Additionally, the **Guard Main Branch** workflow (`.github/workflows/guard-main-branch.yml`) blocks direct Pull Requests into `main` coming from forks or any branch other than `develop` or `hotfix/*` (except automated `release-please` PRs opened by `servusapp-bot[bot]`).

- [x] The PR solves a single issue or delivers a single feature.
- [x] The description explains **what changed**, **why it changed**, and **how to test**.
- [x] API bug fixes include a regression test when applicable.
- [x] New business and permission rules include tests.
- [x] Changes to `schema.prisma` include the migration.
- [x] Visual changes include screenshots (mobile and desktop).

---

## Releases & Versioning

Servus follows **Semantic Versioning (SemVer)** automated by **release-please** from commits:

1. Changes are merged into `develop`;
2. Maintainers merge `develop` → `main` using a **merge commit** (required by `Guard Main Branch`);
3. `release-please` opens/updates the release PR (`chore: release X.Y.Z`) bumping the version and `CHANGELOG.md`;
4. Merging that PR automatically publishes the Git tag and GitHub Release.

---

## Maintainers

- **Daniel Rodrigues da Rocha** · [@DanielRogs](https://github.com/DanielRogs)
- **Davi Rodrigues da Rocha** · [@DaviRogs](https://github.com/DaviRogs)
