# Contributing Guide

[🇧🇷 Português](../../../CONTRIBUTING.md) · 🇺🇸 **English**

Thank you for your interest in contributing to **Servus**! Bug reports, suggestions, documentation improvements, and Pull Requests help make the platform better for the churches that rely on it.

**Contents:** [Before you start](#before-you-start) · [Issues](#issues) · [Local environment](#local-environment) · [Project standards](#project-standards) · [Branches & commits](#branches--commits) · [Pull Requests](#pull-requests) · [Releases](#versions--releases) · [Contributor Agreement](#contributor-license-agreement-cla)

## Before you start

- All interactions in the project follow the **[Code of Conduct](./CODE_OF_CONDUCT.md)**.
- For major changes (new features, architectural shifts, or database changes), **open an issue first** to align the proposal with the maintainers. This avoids work that cannot be accepted.
- The project is distributed under the **[PolyForm Noncommercial 1.0.0](../../../LICENSE.md)** license. To contribute, you must sign the [Contributor License Agreement (CLA)](#contributor-license-agreement-cla).

## Issues

Before opening an issue, search open and closed issues to see whether the topic has already been discussed.

**Bug report**, include:

- steps to reproduce;
- expected behavior vs. observed behavior;
- browser and device (or Node version and OS), the user role involved, and screenshots or logs when helpful.

**Feature request**, explain:

- which day-to-day church or ministry problem it solves;
- how you expect the flow to work;
- which modules and roles would be affected (schedules, agenda, demands, songs, notifications, etc.).

> [!CAUTION]
> **Never open a public issue to report a security vulnerability.** Follow the instructions in the [Security Policy](./SECURITY.md).

## Local environment

1. Fork the repository and clone your fork.
2. Follow the [Quick Start in the README](../../../README.en.md#quick-start) to install dependencies, configure `.env` files, and start the database.
3. To start only part of the project:

   ```sh
   make dev APP=api   # API only
   make dev APP=web   # frontend only
   ```

The `.env.example` files in each app list the required variables. Never commit real `.env` files or secrets.

## Project standards

### API (`apps/api`)

Each domain module lives in `apps/api/src/modules/<module>/`:

| File                           | Responsibility                                            |
| :----------------------------- | :-------------------------------------------------------- |
| `*.routes.js`                  | Routes with `createDocumentedRouter`, rate limit, OpenAPI |
| `*.validation.js`              | Input validation with Zod                                 |
| `*.responses.js`               | Response schemas used in OpenAPI documentation (`/docs`)  |
| `*.controller.js`              | HTTP adaptation, no business logic                        |
| `*.service.js` / `*.policy.js` | Business rules and role/department authorization          |
| `*.repository.js`              | Database access via Prisma                                |
| `__tests__/*.test.js`          | Module tests                                              |

- Every new or changed route must be documented with Zod schemas in `validation` and `responses`.
- Every change in `apps/api/prisma/schema.prisma` must include the corresponding migration (`make db-migrate`).
- Always enforce role and ministry permissions in `*.policy.js` or `*.service.js`, never only in the frontend.

### Frontend (`apps/web`)

- Public routes live in `src/app/(public)/` and authenticated routes in `src/app/(private)/`.
- Group components, services, and utilities by feature in `src/features/<feature>/`.
- Use CSS Modules (`*.module.css`), keeping light/dark themes and mobile responsiveness working.
- To check permissions in the UI, use helpers from `src/lib/roles.js`.

### Code style

- Prettier defines formatting and ESLint checks code quality. A pre-commit hook fixes staged files and includes the fixes in the same commit; errors that cannot be fixed automatically abort it.
- Prefer clear naming over comments explaining what code does.

## Branches & commits

Create a branch from the agreed base (`develop` or `main`) using a prefix that indicates the change type:

```sh
git checkout -b feat/schedule-shift-filter
```

Prefixes: `feat/`, `fix/`, `hotfix/`, `docs/`, `refactor/`, `test/`, `chore/`.

The pre-commit hook rejects commits made directly on `main`.

Commits follow **[Conventional Commits](https://www.conventionalcommits.org/)** and are validated by Commitlint via Husky hooks.

> [!IMPORTANT]
> The project hook blocks `git commit -m "..."`. Use **`git commit`** (without `-m`) or **`npm run commit`** to launch the Commitizen interactive assistant.

| Type       | When to use                            | Example                                        |
| :--------- | :------------------------------------- | :--------------------------------------------- |
| `feat`     | New feature                            | `feat(schedules): add shift filter`            |
| `fix`      | Bug fix                                | `fix(auth): fix refresh token rotation`        |
| `docs`     | Documentation only                     | `docs: update contributing guide`              |
| `refactor` | Internal change without behavior shift | `refactor(agenda): simplify slot calculation`  |
| `test`     | Tests                                  | `test(demands): verify assignee completion`    |
| `style`    | CSS or formatting, no logic            | `style(availability): adjust grid alignment`   |
| `perf`     | Performance                            | `perf(songs): avoid duplicate catalog lookups` |
| `build`    | Build, Docker, or dependencies         | `build(docker): optimize api build cache`      |
| `ci`       | CI pipelines                           | `ci: run lint on pull request`                 |
| `chore`    | General maintenance                    | `chore: update Makefile targets`               |

## Pull Requests

Before opening a PR, run in the repository root:

```sh
npm run lint
npm run test
npm run build
```

Every PR targeting `main` or `develop` automatically runs **lint** and **build** checks for both API and frontend on GitHub Actions, plus a **formatting** check on the changed files. Additionally, the `Guard Main Branch` workflow restricts merges into `main` exclusively to PRs coming from `develop`, `hotfix/*` branches, or automated `release-please` PRs. A PR is only merged once all checks pass.

**Checklist:**

- [ ] The PR solves a single issue or delivers a single feature.
- [ ] The description explains **what changed**, **why**, and **how to test**.
- [ ] API bug fixes include regression tests when applicable.
- [ ] New business and permission rules have tests.
- [ ] Changes in `schema.prisma` include the migration.
- [ ] Visual changes include screenshots (mobile and desktop).

**Review:** a maintainer will evaluate correctness, security, clarity, and adherence to project standards. If changes are requested, push new commits on the same branch. Avoid rewriting history after review has begun unless requested.

## Versions & releases

Servus follows [Semantic Versioning](https://semver.org/), and releases are generated by [release-please](https://github.com/googleapis/release-please) from commit messages:

- `fix` triggers a patch release (1.0.**1**);
- `feat` triggers a minor release (1.**1**.0);
- `!` after the type (e.g., `feat!:`) or `BREAKING CHANGE:` in the commit body triggers a major release (**2**.0.0).

The flow is:

1. Changes are merged into `develop`.
2. Maintainers open a PR from `develop` into `main` and merge it using a **merge commit**, preserving every commit message in `main`.
3. `release-please` opens (or updates) a `chore: release X.Y.Z` PR with the new version and updated `CHANGELOG.md`.
4. Once that PR is merged, the GitHub tag and Release are created automatically.

Therefore, write commit messages with changelog readers in mind.

## Contributor License Agreement (CLA)

For a contribution to be merged, the author must sign the **[Contributor License Agreement (CLA)](./CLA.md)**. Signing is done once and covers all contributions to Servus.

**How to sign:** on your first Pull Request, **CLA Assistant** posts a comment with a link. Sign in with your GitHub account and confirm. The `license/cla` check stays pending until signed, and the PR cannot be merged without it.

**Agreement summary** (the full text in [CLA.md](./CLA.md) governs):

- You remain the author of your contribution.
- You grant the maintainers a free, worldwide, perpetual, irrevocable license to use, modify, distribute, sublicense, and commercialize the contribution, including under other licenses.
- You represent that you have the right to submit the contribution and will identify any third-party material included.
- Maintainers are not obligated to accept any contribution, and no compensation is owed for it.

Questions about the agreement may be sent to **servus.suporte@gmail.com**.

## Maintainers

- **Daniel Rodrigues da Rocha** · [@DanielRogs](https://github.com/DanielRogs)
- **Davi Rodrigues da Rocha** · [@DaviRogs](https://github.com/DaviRogs)
