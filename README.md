<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/brand/servusLogo.svg">
  <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/brand/servusLogo-dark.svg">
  <img alt="Servus" src="./apps/web/public/brand/servusLogo-dark.svg" width="300">
</picture>

<h3>Escalas, agenda, programação e ministérios da sua igreja em um só lugar.</h3>

<p>🇧🇷 <strong>Português</strong> · <a href="./README.en.md">🇺🇸 English</a></p>

<p>
  <a href="https://github.com/DunoTech/ServusApp/releases/latest"><img src="https://img.shields.io/github/v/release/DunoTech/ServusApp?label=vers%C3%A3o" alt="Versão"></a>
  <a href="https://github.com/DunoTech/ServusApp/actions/workflows/build.yml"><img src="https://github.com/DunoTech/ServusApp/actions/workflows/build.yml/badge.svg" alt="Build"></a>
  <a href="https://github.com/DunoTech/ServusApp/actions/workflows/lint.yml"><img src="https://github.com/DunoTech/ServusApp/actions/workflows/lint.yml/badge.svg" alt="Lint"></a>
  <a href="./LICENSE.md"><img src="https://img.shields.io/badge/licen%C3%A7a-PolyForm%20Noncommercial-1570F2" alt="Licença PolyForm Noncommercial 1.0.0"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D24.21-339933?logo=nodedotjs&logoColor=white" alt="Node.js >= 24.21">
  <a href="./CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-bem--vindos-brightgreen" alt="PRs bem-vindos"></a>
  <a href="https://cla-assistant.io/DunoTech/ServusApp"><img src="https://cla-assistant.io/readme/badge/DunoTech/ServusApp" alt="CLA assistant"></a>
</p>

<p>
  <a href="#recursos">Recursos</a> •
  <a href="#início-rápido">Início rápido</a> •
  <a href="#estrutura-do-projeto">Estrutura</a> •
  <a href="#contribuindo">Contribuindo</a> •
  <a href="#licença">Licença</a>
</p>

<br>

<img src="./docs/images/preview-hero.webp" alt="Carrossel das telas do Servus: login, escala do mês, agenda anual pública, disponibilidade, repertório musical, demandas e relatórios" width="100%">

</div>

## Sobre

O **Servus** é um aplicativo web (PWA) para igrejas organizarem seus ministérios. A liderança monta as escalas e a agenda do ano, e os voluntários confirmam presença, pedem trocas e consultam o repertório pelo celular, sem planilhas nem grupos de mensagem.

- **Entrada sem senha e login por QR Code:** cada pessoa acessa com o próprio código de credencial ou aprova o login no computador pelo celular principal, com controle de dispositivos conectados.
- **Respeita a rotina de cada voluntário:** disponibilidade semanal, ausências, culto de domingo preferido e bloqueio automático de conflitos de horário (`1h40`).
- **Instalável no celular:** funciona no navegador e pode ser adicionado à tela inicial (PWA), com notificações Web Push, avisos pelo WhatsApp e check-in presencial por QR Code.
- **Programação ao vivo e telas de retorno:** conduza a ordem do culto em tempo real com cronômetro, avisos no palco, acompanhamento para espectadores autorizados e telas de retorno com link fixo sem login.

## Recursos

| Recurso                   | O que oferece                                                                                                                                                                                                                                                                                                                                                                                                          |
| :------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Escalas**               | Rascunho e publicação, início e término, eventos de vários dias com subescalas diárias, preenchimento manual, automático ou voluntário, conflitos (`1h40`), confirmação e check-in QR até as `23:59` e PNG.                                                                                                                                                                                                            |
| **Trocas**                | O voluntário indica um substituto do próprio ministério (respeitando o horário de término) e a escala é atualizada quando o colega aceita.                                                                                                                                                                                                                                                                             |
| **Agenda anual**          | Calendário público sem login, eventos de vários dias, criação a partir de cultos modelo, antecedência configurável por ministério, indicação de eventos ao vivo, avisos de publicação e geração automática de escalas.                                                                                                                                                                                                 |
| **Disponibilidade**       | Rotina por turno (manhã, tarde, noite), culto de domingo preferido e períodos de ausência.                                                                                                                                                                                                                                                                                                                             |
| **Músicas**               | Repertório de cada culto agrupado por dia, com busca de faixas, prévia de áudio, tom, BPM e letras.                                                                                                                                                                                                                                                                                                                    |
| **Programação**           | Ordem do culto em blocos com duração, cópia de blocos de outras programações e do histórico, reordenação por arraste, controle ao vivo em tempo real (SSE) com ajuste rápido de tempo, horário previsto de término, presença em tempo real de quem está no controle, avanço automático, avisos em tela, histórico de execuções com variação e acompanhamento ao vivo em janela dedicada para espectadores autorizados. |
| **Telas de retorno**      | Telas públicas com link fixo sem login, reservas com antecedência configurável (inclusive eventos de vários dias), prevenção de conflitos, contador de telas conectadas, modo descanso com relógio e próxima reserva, avisos destacados e Wake Lock.                                                                                                                                                                   |
| **Demandas**              | Tarefas internas por ministério, com prazo, múltiplos responsáveis e filtros por andamento.                                                                                                                                                                                                                                                                                                                            |
| **Relatórios**            | Indicadores reais para a liderança (cobertura, confirmação, check-in, recusas, trocas, faltas e saúde da equipe) com snapshots mensais de 12 meses, visão individual, além do acompanhamento de envios e gastos do WhatsApp.                                                                                                                                                                                           |
| **Acesso e dispositivos** | Entrada por código de credencial ou login por QR Code no computador, limite de 4 dispositivos e gestão pelo celular principal.                                                                                                                                                                                                                                                                                         |
| **Notificações**          | Avisos no aplicativo, urgências, notificações no dispositivo (Web Push) e avisos pelo WhatsApp com controle por ministério, prioridade por papel para lideranças, limite mensal de gastos e preferência individual no perfil.                                                                                                                                                                                          |

O acesso se adapta ao papel de cada pessoa: administração, liderança geral, gerentes de ministério, responsáveis de escala e voluntários.

<details>
<summary><strong>Ver mais telas</strong></summary>
<br>

<p align="center">
  <strong>Entrada sem senha e QR Code</strong><br>
  <img src="./docs/images/preview-login.png" alt="Entrada sem senha e QR Code" width="100%">
</p>

|                                 Escala do mês                                  |                              Agenda anual pública                              |
| :----------------------------------------------------------------------------: | :----------------------------------------------------------------------------: |
|      <img src="./docs/images/preview-schedules.png" alt="Escala do mês">       |    <img src="./docs/images/preview-agenda.png" alt="Agenda anual pública">     |
|                           **Minha disponibilidade**                            |                            **Repertório do culto**                             |
| <img src="./docs/images/preview-availability.png" alt="Minha disponibilidade"> |     <img src="./docs/images/preview-songs.png" alt="Repertório do culto">      |
|                           **Demandas do ministério**                           |                         **Relatórios de participação**                         |
|   <img src="./docs/images/preview-demands.png" alt="Demandas do ministério">   | <img src="./docs/images/preview-reports.png" alt="Relatórios de participação"> |
|                            **Programação do culto**                            |                              **Telas de retorno**                              |
|    <img src="./docs/images/preview-liturgy.png" alt="Programação do culto">    |  <img src="./docs/images/preview-return-screens.png" alt="Telas de retorno">   |

</details>

## Início rápido

**Pré-requisitos:** [Node.js](https://nodejs.org/) `>= 24.21`, npm `>= 11.19`, [Docker](https://www.docker.com/) e Make.

```sh
git clone https://github.com/DunoTech/ServusApp.git
cd ServusApp
make setup
```

O `make setup` instala as dependências e cria os arquivos `.env`, `apps/api/.env` e `apps/web/.env` a partir dos modelos. Preencha as variáveis e depois rode:

```sh
make db-up        # sobe o PostgreSQL em um container
make db-migrate   # aplica as migrações
make db-seed      # cria as credenciais iniciais
make dev          # inicia a API e o frontend em modo de desenvolvimento
```

| Serviço                       | Endereço                              |
| :---------------------------- | :------------------------------------ |
| Aplicação                     | http://localhost:3000                 |
| Agenda pública                | http://localhost:3000/agenda-anual    |
| Tela de retorno pública       | http://localhost:3000/retorno/<token> |
| API                           | http://localhost:3333                 |
| Documentação da API (Swagger) | http://localhost:3333/docs            |

Para rodar tudo em containers, como em produção, use `make up`. Para testar em outro dispositivo (celular ou TV), use `make tunnel` (HTTPS via SSH) ou `make tunnel PROVIDER=lan` (mesma rede Wi-Fi). O comando `make help` lista todos os atalhos disponíveis.

## Estrutura do projeto

Monorepo com [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces) e [Turborepo](https://turbo.build/):

```text
apps/
├── api/        API REST · Node.js, Express 5, Prisma, PostgreSQL
└── web/        Aplicação web (PWA) · Next.js 16, React 19
packages/
├── ui/         componentes React compartilhados
├── logger/     logger isomórfico
├── eslint-config/
└── jest-presets/
```

| Comando          | O que faz                                       |
| :--------------- | :---------------------------------------------- |
| `npm run dev`    | Inicia todos os apps em modo de desenvolvimento |
| `npm run build`  | Gera o build de produção                        |
| `npm run lint`   | Executa o ESLint em todos os pacotes            |
| `npm run test`   | Executa os testes automatizados                 |
| `npm run format` | Formata o código com o Prettier                 |

## Contribuindo

Contribuições são bem-vindas: correções, melhorias, documentação e relatos de bugs. Antes de começar, leia o **[Guia de Contribuição](./CONTRIBUTING.md)**. Ele explica o fluxo de trabalho e os padrões do projeto. Para ter um Pull Request integrado, é preciso assinar o **[Acordo de Licença de Contribuidor (CLA)](./CLA.md)**, uma única vez, direto no PR.

Todas as pessoas participantes devem seguir o **[Código de Conduta](./CODE_OF_CONDUCT.md)**.

Encontrou uma vulnerabilidade? **Não abra uma issue pública.** Siga a **[Política de Segurança](./SECURITY.md)**.

## Licença

O Servus é distribuído sob a licença **[PolyForm Noncommercial 1.0.0](./LICENSE.md)**.

- **Permitido:** usar, estudar, modificar e redistribuir para fins não comerciais. Isso inclui uso pessoal e uso por igrejas, instituições de ensino e organizações sem fins lucrativos.
- **Não permitido:** uso comercial (por exemplo, vender o software ou oferecê-lo como serviço pago) sem autorização prévia dos autores.

Para licenciamento comercial, escreva para **servus.suporte@gmail.com**.

> [!NOTE]
> Por restringir o uso comercial, a PolyForm Noncommercial não é uma licença de código aberto pela definição da [OSI](https://opensource.org/osd). O código é público para consulta, aprendizado e contribuição.

## Autores

Produzido pelo **[Duno](https://github.com/DunoTech)**, iniciativa fundada e mantida por **[Daniel Rodrigues da Rocha](https://github.com/DanielRogs)** e **[Davi Rodrigues da Rocha](https://github.com/DaviRogs)**.

<p>
  <a href="https://github.com/DunoTech">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/brand/dunoLogo.svg">
      <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/brand/dunoLogo-dark.svg">
      <img alt="Duno" src="./apps/web/public/brand/dunoLogo-dark.svg" width="96">
    </picture>
  </a>
</p>

<sub>Copyright © 2026 Daniel Rodrigues da Rocha e Davi Rodrigues da Rocha.</sub>
