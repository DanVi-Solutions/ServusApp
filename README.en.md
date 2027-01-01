<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/brand/servusLogo.svg">
  <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/brand/servusLogo-dark.svg">
  <img alt="Servus" src="./apps/web/public/brand/servusLogo-dark.svg" width="300">
</picture>

<h3>Schedules, annual calendar, service programming, and church ministries in one place.</h3>

<p><a href="./README.md">🇧🇷 Português</a> · 🇺🇸 <strong>English</strong></p>

<p>
  <a href="https://github.com/DunoTech/ServusApp/releases/latest"><img src="https://img.shields.io/github/v/release/DunoTech/ServusApp?label=version" alt="Version"></a>
  <a href="https://github.com/DunoTech/ServusApp/actions/workflows/build.yml"><img src="https://github.com/DunoTech/ServusApp/actions/workflows/build.yml/badge.svg" alt="Build"></a>
  <a href="https://github.com/DunoTech/ServusApp/actions/workflows/lint.yml"><img src="https://img.shields.io/github/actions/workflow/status/DunoTech/ServusApp/lint.yml?label=lint" alt="Lint"></a>
  <a href="./LICENSE.md"><img src="https://img.shields.io/badge/license-PolyForm%20Noncommercial-1570F2" alt="PolyForm Noncommercial 1.0.0 License"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D24.21-339933?logo=nodedotjs&logoColor=white" alt="Node.js >= 24.21">
  <a href="./docs/i18n/en/CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen" alt="PRs welcome"></a>
  <a href="https://cla-assistant.io/DunoTech/ServusApp"><img src="https://cla-assistant.io/readme/badge/DunoTech/ServusApp" alt="CLA assistant"></a>
</p>

<p>
  <a href="#features">Features</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#project-structure">Structure</a> •
  <a href="#contributing">Contributing</a> •
  <a href="#license">License</a>
</p>

<br>

<img src="./docs/images/preview-hero.webp" alt="Servus screens carousel: login, monthly schedule, annual public calendar, availability, worship repertoire, demands, and reports" width="100%">

</div>

> [!NOTE]
> The Servus web interface and API messages are currently available in Brazilian Portuguese (`pt-BR`).

## About

**Servus** is a web application (PWA) for churches to organize their ministries. Leadership builds schedules and the annual calendar, while volunteers confirm attendance, request swaps, and check the worship repertoire from their phones—without spreadsheets or messaging groups.

- **Passwordless login & QR Code sign-in:** each person signs in with their individual credential code or approves desktop login from their primary phone, with connected device management.
- **Respects each volunteer's routine:** weekly availability, absences, preferred Sunday service, and automatic schedule overlap prevention (`1h40` minimum gap).
- **Installable on mobile:** runs in the browser and can be added to the home screen (PWA), with Web Push notifications, WhatsApp alerts, and on-site QR Code check-in.
- **Live service programming & return screens:** run the order of service in real time with a countdown timer, stage alerts, a live dock for authorized spectators, and passwordless stage return screens via fixed links.

## Features

| Feature                 | What it offers                                                                                                                                                                                                                                                                                                                                 |
| :---------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Schedules**           | Draft and publish, start/end times, multi-day events with daily sub-schedules, manual/auto/self-signup filling, overlap blocking (`1h40`), attendance confirmation & QR Code check-in open until `23:59`, and PNG export.                                                                                                                      |
| **Swaps**               | Volunteers nominate a substitute from the same ministry (respecting the schedule end time), and the schedule updates automatically once accepted.                                                                                                                                                                                              |
| **Annual Calendar**     | Public church calendar with no login required, multi-day events, creation from recurring service templates, configurable per-ministry lead time, live event indicators, publication alerts, and automatic schedule generation.                                                                                                                 |
| **Availability**        | Weekly routine by shift (morning, afternoon, evening), preferred Sunday service, and absence periods.                                                                                                                                                                                                                                          |
| **Songs**               | Service repertoire grouped by day, with track search, audio preview, musical key, BPM, and lyrics.                                                                                                                                                                                                                                             |
| **Service Programming** | Order of service in draggable time blocks, copying blocks from other programs and run history, real-time live control (SSE) with quick time adjustments, projected end time, live presence of control-mode operators, auto-advance, full-screen alerts, run history with timing variance, and a dedicated live dock for authorized spectators. |
| **Return Screens**      | Public stage displays via fixed links with no login required, reservations with configurable lead time (including multi-day events), conflict prevention, connected displays counter, idle clock & next-reservation mode, highlighted alerts, and Wake Lock.                                                                                   |
| **Demands**             | Internal ministry tasks with deadlines, multiple assignees, and progress filters.                                                                                                                                                                                                                                                              |
| **Reports**             | Real operational metrics for leadership (coverage, confirmation, check-in, declines, swaps, no-shows, and team health) with 12-month historical snapshots, individual volunteer views, and WhatsApp delivery and spending tracking.                                                                                                            |
| **Access & Devices**    | Credential code login or desktop QR Code login, 4-device limit, and management via the primary phone.                                                                                                                                                                                                                                          |
| **Notifications**       | In-app alerts, urgent notices, Web Push device notifications, and WhatsApp alerts with per-ministry controls, role-based priority for leadership, monthly spending limits, and individual profile preferences.                                                                                                                                 |

Access adapts to each person's role: administrator, general manager, department manager, scheduler manager, and volunteer.

<details>
<summary><strong>View more screens</strong></summary>
<br>

<p align="center">
  <strong>Passwordless login &amp; QR Code</strong><br>
  <img src="./docs/images/preview-login.png" alt="Passwordless login and QR Code" width="100%">
</p>

|                             Monthly Schedule                             |                          Public Annual Calendar                           |
| :----------------------------------------------------------------------: | :-----------------------------------------------------------------------: |
|  <img src="./docs/images/preview-schedules.png" alt="Monthly Schedule">  | <img src="./docs/images/preview-agenda.png" alt="Public Annual Calendar"> |
|                           **My Availability**                            |                          **Worship Repertoire**                           |
| <img src="./docs/images/preview-availability.png" alt="My Availability"> |   <img src="./docs/images/preview-songs.png" alt="Worship Repertoire">    |
|                           **Ministry Demands**                           |                         **Participation Reports**                         |
|   <img src="./docs/images/preview-demands.png" alt="Ministry Demands">   | <img src="./docs/images/preview-reports.png" alt="Participation Reports"> |
|                         **Service Programming**                          |                            **Return Screens**                             |
| <img src="./docs/images/preview-liturgy.png" alt="Service Programming">  | <img src="./docs/images/preview-return-screens.png" alt="Return Screens"> |

</details>

## Quick Start

**Prerequisites:** [Node.js](https://nodejs.org/) `>= 24.21`, npm `>= 11.19`, [Docker](https://www.docker.com/), and Make.

```sh
git clone https://github.com/DunoTech/ServusApp.git
cd ServusApp
make setup
```

`make setup` installs workspace dependencies and creates `.env`, `apps/api/.env`, and `apps/web/.env` from templates. Fill in the variables and run:

```sh
make db-up        # starts PostgreSQL in a container
make db-migrate   # applies database migrations
make db-seed      # creates initial credentials
make dev          # starts API and frontend in development mode
```

| Service                | URL                                   |
| :--------------------- | :------------------------------------ |
| Web Application        | http://localhost:3000                 |
| Public Annual Calendar | http://localhost:3000/agenda-anual    |
| Public Return Screen   | http://localhost:3000/retorno/<token> |
| API                    | http://localhost:3333                 |
| API Docs (Swagger)     | http://localhost:3333/docs            |

To run everything in containers like production, use `make up`. To test on another device (phone or TV), use `make tunnel` (HTTPS via SSH) or `make tunnel PROVIDER=lan` (same Wi-Fi network). Run `make help` to see all available shortcuts.

## Project Structure

Monorepo powered by [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces) and [Turborepo](https://turbo.build/):

```text
apps/
├── api/        REST API · Node.js, Express 5, Prisma, PostgreSQL
└── web/        Web App (PWA) · Next.js 16, React 19
packages/
├── ui/         shared React components
├── logger/     isomorphic logger
├── eslint-config/
└── jest-presets/
```

| Command          | What it does                        |
| :--------------- | :---------------------------------- |
| `npm run dev`    | Starts all apps in development mode |
| `npm run build`  | Creates the production build        |
| `npm run lint`   | Runs ESLint across all packages     |
| `npm run test`   | Runs automated tests                |
| `npm run format` | Formats code with Prettier          |

## Contributing

Contributions are welcome: bug fixes, improvements, documentation, and issue reports. Before starting, read the **[Contributing Guide](./docs/i18n/en/CONTRIBUTING.md)** for workflow and project standards. To get a Pull Request merged, you must sign the **[Contributor License Agreement (CLA)](./docs/i18n/en/CLA.md)** once, directly on the PR.

All participants must follow the **[Code of Conduct](./docs/i18n/en/CODE_OF_CONDUCT.md)**.

Found a security vulnerability? **Do not open a public issue.** Follow the **[Security Policy](./docs/i18n/en/SECURITY.md)**.

## License

Servus is distributed under the **[PolyForm Noncommercial 1.0.0](./LICENSE.md)** license.

- **Permitted:** use, study, modify, and redistribute for noncommercial purposes—including personal use and use by churches, educational institutions, and nonprofit organizations.
- **Not permitted:** commercial use (such as selling the software or offering it as a paid SaaS) without prior authorization from the authors.

For commercial licensing, write to **servus.suporte@gmail.com**.

> [!NOTE]
> Because it restricts commercial use, PolyForm Noncommercial is not an open-source license under the [OSI](https://opensource.org/osd) definition. The source code is public for inspection, learning, and contribution.

## Authors

Produced by **[Duno](https://github.com/DunoTech)**, founded and maintained by **[Daniel Rodrigues da Rocha](https://github.com/DanielRogs)** and **[Davi Rodrigues da Rocha](https://github.com/DaviRogs)**.

<p>
  <a href="https://github.com/DunoTech">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/brand/dunoLogo.svg">
      <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/brand/dunoLogo-dark.svg">
      <img alt="Duno" src="./apps/web/public/brand/dunoLogo-dark.svg" width="96">
    </picture>
  </a>
</p>

<sub>Copyright © 2026 Daniel Rodrigues da Rocha and Davi Rodrigues da Rocha.</sub>
