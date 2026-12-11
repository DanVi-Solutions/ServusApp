<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/brand/servusLogo.svg">
  <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/brand/servusLogo-dark.svg">
  <img alt="Servus" src="./apps/web/public/brand/servusLogo-dark.svg" width="300">
</picture>

<h3>Escalas, agenda e ministérios da sua igreja em um só lugar.</h3>

<p>
  <a href="https://github.com/DanVi-Solutions/ServusApp/releases/latest"><img src="https://img.shields.io/github/v/release/DanVi-Solutions/ServusApp?label=vers%C3%A3o" alt="Versão"></a>
  <a href="https://github.com/DanVi-Solutions/ServusApp/actions/workflows/build.yml"><img src="https://github.com/DanVi-Solutions/ServusApp/actions/workflows/build.yml/badge.svg" alt="Build"></a>
  <a href="https://github.com/DanVi-Solutions/ServusApp/actions/workflows/lint.yml"><img src="https://github.com/DanVi-Solutions/ServusApp/actions/workflows/lint.yml/badge.svg" alt="Lint"></a>
  <a href="./LICENSE.md"><img src="https://img.shields.io/badge/licen%C3%A7a-PolyForm%20Noncommercial-1570F2" alt="Licença PolyForm Noncommercial 1.0.0"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D24.21-339933?logo=nodedotjs&logoColor=white" alt="Node.js >= 24.21">
  <a href="./CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-bem--vindos-brightgreen" alt="PRs bem-vindos"></a>
  <a href="https://cla-assistant.io/DanVi-Solutions/ServusApp"><img src="https://cla-assistant.io/readme/badge/DanVi-Solutions/ServusApp" alt="CLA assistant"></a>
</p>

<p>
  <a href="#recursos">Recursos</a> •
  <a href="#início-rápido">Início rápido</a> •
  <a href="#estrutura-do-projeto">Estrutura</a> •
  <a href="#contribuindo">Contribuindo</a> •
  <a href="#licença">Licença</a>
</p>

<br>

<img src="./docs/images/preview-hero.png" alt="Telas do Servus: escala do mês em destaque, com o repertório do culto e a agenda anual ao fundo" width="100%">

</div>

## Sobre

O **Servus** é um aplicativo web (PWA) para igrejas organizarem seus ministérios. A liderança monta as escalas e a agenda do ano, e os voluntários confirmam presença, pedem trocas e consultam o repertório pelo celular, sem planilhas nem grupos de mensagem.

- **Entrada sem senha:** cada pessoa acessa com o próprio código de credencial.
- **Respeita a rotina de cada voluntário:** disponibilidade semanal, ausências e o culto de domingo que a pessoa frequenta.
- **Instalável no celular:** funciona no navegador e pode ser adicionado à tela inicial, com notificações no dispositivo.

## Recursos

| Recurso             | O que oferece                                                                                                                                  |
| :------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| **Escalas**         | Rascunho e publicação, preenchimento manual, automático ou por inscrição voluntária, confirmação de presença, check-in e exportação em imagem. |
| **Trocas**          | O voluntário indica um substituto do próprio ministério e a escala é atualizada quando o colega aceita.                                        |
| **Agenda anual**    | Calendário público da igreja, sem login, com eventos recorrentes e criação automática das escalas dos ministérios envolvidos.                  |
| **Disponibilidade** | Rotina por turno (manhã, tarde, noite), culto de domingo preferido e períodos de ausência.                                                     |
| **Músicas**         | Repertório de cada culto com busca de faixas, prévia de áudio, tom, BPM e letras.                                                              |
| **Demandas**        | Tarefas internas por ministério, com prazo e responsável.                                                                                      |
| **Integrações**     | Notificações no dispositivo (Web Push).                                                                                                        |

O acesso se adapta ao papel de cada pessoa: administração, liderança geral, gerentes de ministério, responsáveis de escala e voluntários.

<details>
<summary><strong>Ver mais telas</strong></summary>
<br>

|                              Escala do mês                              |                              Repertório do culto                               |
| :---------------------------------------------------------------------: | :----------------------------------------------------------------------------: |
|   <img src="./docs/images/preview-schedules.png" alt="Escala do mês">   |     <img src="./docs/images/preview-songs.png" alt="Repertório do culto">      |
|                        **Agenda anual pública**                         |                           **Minha disponibilidade**                            |
| <img src="./docs/images/preview-agenda.png" alt="Agenda anual pública"> | <img src="./docs/images/preview-availability.png" alt="Minha disponibilidade"> |

</details>

## Início rápido

**Pré-requisitos:** [Node.js](https://nodejs.org/) `>= 24.21`, npm `>= 11.19`, [Docker](https://www.docker.com/) e Make.

```sh
git clone https://github.com/DanVi-Solutions/ServusApp.git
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

| Serviço                       | Endereço                           |
| :---------------------------- | :--------------------------------- |
| Aplicação                     | http://localhost:3000              |
| Agenda pública                | http://localhost:3000/agenda-anual |
| API                           | http://localhost:3333              |
| Documentação da API (Swagger) | http://localhost:3333/docs         |

Para rodar tudo em containers, como em produção, use `make up`. O comando `make help` lista todos os atalhos disponíveis.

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

Criado e mantido por **[Daniel Rodrigues da Rocha](https://github.com/DanielRogs)** e **[Davi Rodrigues da Rocha](https://github.com/DaviRogs)**.

<sub>Copyright © 2026 Daniel Rodrigues da Rocha e Davi Rodrigues da Rocha.</sub>
