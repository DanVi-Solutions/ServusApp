# Guia de Contribuição

🇧🇷 **Português** · [🇺🇸 English](./docs/i18n/en/CONTRIBUTING.md)

Obrigado pelo interesse em contribuir com o **Servus**! Relatos de bugs, sugestões, melhorias na documentação e Pull Requests ajudam a tornar a plataforma melhor para as igrejas que a usam.

**Índice:** [Antes de começar](#antes-de-começar) · [Issues](#issues) · [Ambiente local](#ambiente-local) · [Padrões do projeto](#padrões-do-projeto) · [Branches e commits](#branches-e-commits) · [Pull Requests](#pull-requests) · [Releases](#versões-e-releases) · [Acordo de contribuidor](#acordo-de-contribuidor-cla)

## Antes de começar

- Todas as interações no projeto seguem o **[Código de Conduta](./CODE_OF_CONDUCT.md)**.
- Para mudanças grandes (novas funcionalidades, mudanças de arquitetura ou no banco de dados), **abra uma issue antes** para alinhar a proposta com os mantenedores. Isso evita trabalho que não poderá ser aceito.
- O projeto é distribuído sob a **[PolyForm Noncommercial 1.0.0](./LICENSE.md)**. Para contribuir, é preciso assinar o [Acordo de Licença de Contribuidor (CLA)](#acordo-de-contribuidor-cla).

## Issues

Antes de abrir uma issue, procure nas issues abertas e fechadas para ver se o assunto já foi tratado.

**Relato de bug**, inclua:

- os passos para reproduzir;
- o comportamento esperado e o comportamento observado;
- navegador e dispositivo (ou versão do Node e sistema operacional), o papel do usuário envolvido e capturas de tela ou logs, quando ajudarem.

**Sugestão de funcionalidade**, explique:

- qual problema do dia a dia da igreja ou do ministério ela resolve;
- como você imagina o fluxo funcionando;
- quais módulos e papéis seriam afetados (escalas, agenda, demandas, músicas, notificações etc.).

> [!CAUTION]
> **Nunca abra uma issue pública para relatar uma vulnerabilidade de segurança.** Siga as instruções da [Política de Segurança](./SECURITY.md).

## Ambiente local

1. Faça um fork do repositório e clone o seu fork.
2. Siga o [Início rápido do README](./README.md#início-rápido) para instalar as dependências, configurar os arquivos `.env` e subir o banco.
3. Para iniciar apenas uma parte do projeto:

   ```sh
   make dev APP=api   # apenas a API
   make dev APP=web   # apenas o frontend
   ```

Os arquivos `.env.example` de cada app listam as variáveis necessárias. Nunca faça commit de arquivos `.env` nem de segredos.

## Padrões do projeto

### API (`apps/api`)

Cada módulo de domínio fica em `apps/api/src/modules/<modulo>/`:

| Arquivo                        | Responsabilidade                                                   |
| :----------------------------- | :----------------------------------------------------------------- |
| `*.routes.js`                  | Rotas com `createDocumentedRouter`, rate limit e metadados OpenAPI |
| `*.validation.js`              | Validação de entrada com Zod                                       |
| `*.responses.js`               | Schemas de resposta usados na documentação (`/docs`)               |
| `*.controller.js`              | Adaptação HTTP, sem regra de negócio                               |
| `*.service.js` / `*.policy.js` | Regras de negócio e autorização por papel e ministério             |
| `*.repository.js`              | Acesso ao banco via Prisma                                         |
| `__tests__/*.test.js`          | Testes do módulo                                                   |

- Toda rota nova ou alterada deve estar documentada com schemas Zod em `validation` e `responses`.
- Toda mudança em `apps/api/prisma/schema.prisma` precisa vir com a migração correspondente (`make db-migrate`).
- Verifique permissões de papel e de ministério sempre no `*.policy.js` ou no `*.service.js`, nunca só no frontend.

### Frontend (`apps/web`)

- Rotas públicas ficam em `src/app/(public)/` e rotas autenticadas em `src/app/(private)/`.
- Agrupe componentes, serviços e utilitários por funcionalidade em `src/features/<feature>/`.
- Use CSS Modules (`*.module.css`), mantendo os temas claro e escuro e o layout mobile funcionando.
- Para checar permissões na interface, use os helpers de `src/lib/roles.js`.

### Estilo de código

- O Prettier define a formatação e o ESLint verifica o código. Um hook de pre-commit corrige os arquivos preparados e inclui as correções no mesmo commit; erros sem correção automática o cancelam.
- Prefira nomes claros a comentários que explicam o que o código faz.

## Branches e commits

Crie uma branch a partir da base combinada na issue (`main` ou `develop`), com um prefixo que indique o tipo de mudança:

```sh
git checkout -b feat/filtro-escalas-por-turno
```

Prefixos: `feat/`, `fix/`, `hotfix/`, `docs/`, `refactor/`, `test/`, `chore/`.

O hook de pre-commit recusa commits feitos direto na `main`.

Os commits seguem o padrão **[Conventional Commits](https://www.conventionalcommits.org/pt-br/)** e são validados pelo Commitlint, por meio de hooks do Husky.

> [!IMPORTANT]
> O hook do projeto bloqueia `git commit -m "..."`. Use **`git commit`** (sem `-m`) ou **`npm run commit`** para abrir o assistente do Commitizen.

| Tipo       | Quando usar                               | Exemplo                                            |
| :--------- | :---------------------------------------- | :------------------------------------------------- |
| `feat`     | Nova funcionalidade                       | `feat(schedules): adiciona filtro por turno`       |
| `fix`      | Correção de bug                           | `fix(auth): corrige rotação de refresh token`      |
| `docs`     | Apenas documentação                       | `docs: atualiza guia de contribuição`              |
| `refactor` | Mudança interna sem alterar comportamento | `refactor(agenda): simplifica cálculo de slots`    |
| `test`     | Testes                                    | `test(demands): valida conclusão com responsável`  |
| `style`    | CSS ou formatação, sem lógica             | `style(availability): ajusta alinhamento da grade` |
| `perf`     | Desempenho                                | `perf(songs): evita buscas duplicadas no catálogo` |
| `build`    | Build, Docker ou dependências             | `build(docker): otimiza cache da api`              |
| `ci`       | Pipelines de CI                           | `ci: executa lint no pull request`                 |
| `chore`    | Manutenção geral                          | `chore: atualiza comandos do Makefile`             |

## Pull Requests

Antes de abrir o PR, rode na raiz do repositório:

```sh
npm run lint
npm run test
npm run build
```

Todo PR para `main` ou `develop` passa automaticamente pelas verificações de **lint** e **build** da API e do frontend no GitHub Actions, além da **formatação** dos arquivos alterados. Além disso, o workflow `Guard Main Branch` aceita PRs na `main` apenas a partir de `develop`, de branches `hotfix/*` ou do PR automático do `release-please`. O PR só é integrado com todas as verificações aprovadas.

**Checklist:**

- [ ] O PR resolve um único problema ou entrega uma única funcionalidade.
- [ ] A descrição explica **o que mudou**, **por que mudou** e **como testar**.
- [ ] Correções de bug na API vêm com teste de regressão, quando possível.
- [ ] Novas regras de negócio e de permissão têm testes.
- [ ] Mudanças no `schema.prisma` incluem a migração.
- [ ] Mudanças visuais incluem capturas de tela (mobile e desktop).

**Revisão:** um mantenedor vai avaliar corretude, segurança, clareza e aderência aos padrões. Se forem pedidos ajustes, envie novos commits na mesma branch. Evite reescrever o histórico depois que a revisão começar, a menos que isso seja pedido.

## Versões e releases

O Servus segue o [Versionamento Semântico](https://semver.org/lang/pt-BR/), e as releases são geradas pelo [release-please](https://github.com/googleapis/release-please) a partir das mensagens de commit:

- `fix` gera uma versão de correção (1.0.**1**);
- `feat` gera uma versão de funcionalidade (1.**1**.0);
- `!` depois do tipo (por exemplo, `feat!:`) ou `BREAKING CHANGE:` no corpo do commit gera uma versão maior (**2**.0.0).

O fluxo é este:

1. As mudanças são integradas na `develop`.
2. Os mantenedores abrem um PR da `develop` para a `main` e o integram com **merge commit**, para que cada commit chegue à `main` com a sua mensagem.
3. O release-please abre (ou atualiza) um PR `chore: release X.Y.Z` com a nova versão e o `CHANGELOG.md` atualizado.
4. Quando esse PR é integrado, a tag e a Release no GitHub são criadas.

Por isso, escreva mensagens de commit pensando em quem vai ler o changelog.

## Acordo de contribuidor (CLA)

Para que uma contribuição possa ser integrada, a pessoa autora precisa assinar o **[Acordo de Licença de Contribuidor (CLA)](./CLA.md)**. A assinatura é feita uma única vez e vale para todas as contribuições ao Servus.

**Como assinar:** no seu primeiro Pull Request, o **CLA Assistant** comenta com um link. Entre com a sua conta do GitHub e confirme. O check `license/cla` fica pendente até a assinatura, e o PR não pode ser integrado sem ela.

**Resumo do acordo** (o texto completo no [CLA.md](./CLA.md) é o que vale):

- Você continua sendo autor da sua contribuição.
- Você concede aos mantenedores uma licença gratuita, mundial, perpétua e irrevogável para usar, modificar, distribuir, sublicenciar e comercializar a contribuição, inclusive sob outras licenças.
- Você declara que tem o direito de enviar a contribuição e vai identificar qualquer material de terceiros incluído.
- Os mantenedores não são obrigados a aceitar a contribuição, e nenhuma remuneração é devida por ela.

Dúvidas sobre o acordo podem ser enviadas para **servus.suporte@gmail.com**.

## Mantenedores

- **Daniel Rodrigues da Rocha** · [@DanielRogs](https://github.com/DanielRogs)
- **Davi Rodrigues da Rocha** · [@DaviRogs](https://github.com/DaviRogs)
