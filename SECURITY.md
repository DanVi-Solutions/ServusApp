<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/brand/servusLogo.svg">
  <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/brand/servusLogo-dark.svg">
  <img alt="Servus" src="./apps/web/public/brand/servusLogo-dark.svg" width="320">
</picture>

<h2>Política de Segurança</h2>

<p>
  Diretrizes para reporte responsável de vulnerabilidades e boas práticas de proteção no <strong>Servus</strong>.
</p>

<p>
  <a href="#versões-suportadas">Versões Suportadas</a> •
  <a href="#como-reportar-uma-vulnerabilidade">Como Reportar</a> •
  <a href="#processo-de-resposta-e-divulgação">Processo de Resposta</a> •
  <a href="#áreas-críticas-de-segurança-no-servus">Áreas Críticas</a> •
  <a href="#boas-práticas-para-implantação">Boas Práticas</a> •
  <a href="#mantenedores">Mantenedores</a>
</p>

</div>

---

## Versões Suportadas

As atualizações e correções de segurança são aplicadas continuamente na linha principal do projeto:

| Versão / Branch | Suportada |
| :--- | :---: |
| `main` (versão atual) | ✅ |
| Branches de desenvolvimento antigas / commits históricos | ❌ |

---

## Como Reportar uma Vulnerabilidade

> [!CAUTION]
> **Nunca divulgue vulnerabilidades de segurança em *issues* públicas, *Pull Requests* ou discussões abertas.**
> O reporte público prematuro pode expor dados e sessões de igrejas e voluntários que utilizam a plataforma.

Se você descobrir uma falha de segurança no **Servus**, reporte em privado por um dos canais abaixo:

1. **GitHub Security Advisories (Recomendado):** acesse a aba **Security → Advisories → Report a vulnerability** diretamente no repositório oficial do projeto no GitHub.
2. **Contato direto com os mantenedores:** caso não consiga utilizar o *Security Advisory*, entre em contato em privado com os [mantenedores](#mantenedores).

### O que incluir no relato
Para acelerar a análise e reprodução com segurança, inclua sempre que possível:
- Descrição clara da vulnerabilidade e do módulo/arquivo afetado (`apps/api`, `apps/web` ou infraestrutura);
- Passo a passo detalhado para reprodução ou *Proof of Concept* (PoC);
- Impacto potencial (ex.: escalonamento de privilégios entre papéis, acesso indevido entre ministérios, vazamento de tokens);
- Sugestão de mitigação ou correção, caso tenha identificado uma.

---

## Processo de Resposta e Divulgação

Ao receber um relato de segurança, seguimos este fluxo:

1. **Confirmação:** confirmaremos o recebimento do relato em até **72 horas**.
2. **Triagem e Avaliação:** validaremos a reprodução, gravidade e escopo do problema dentro dos módulos afetados.
3. **Correção em Privado:** desenvolveremos e testaremos o patch com testes de regressão antes de torná-lo público.
4. **Divulgação Coordenada:** após a publicação da correção, o incidente poderá ser documentado com créditos ao pesquisador (caso deseje ser creditado).

---

## Áreas Críticas de Segurança no Servus

Valorizamos especialmente relatos relacionados aos fluxos mais sensíveis da arquitetura:

- **Autenticação sem senha:** emissão, validação, expiração e recuperação de códigos de credencial (`SVS-XXXXXXXXXX`).
- **Sessões e Tokens:** assinatura de JWTs, rotação e revogação de *refresh tokens* (`apps/api/src/modules/auth` e `sessions`).
- **Controle de Acesso (RBAC):** isolamento de permissões entre papéis (`DEVELOPER`, `ADMINISTRATOR`, `GENERAL_MANAGER`, `DEPARTMENT_MANAGER`, `SCHEDULER_MANAGER`, `VOLUNTEER`) e entre ministérios distintos.
- **Integração OAuth2 (Google Agenda):** fluxo de callback, validação de estado e criptografia de tokens armazenados.
- **Proteção de Endpoints:** validação de entrada com **Zod**, cabeçalhos de segurança e políticas de *rate limiting*.

---

## Boas Práticas para Implantação

Se você estiver hospedando uma instância própria do Servus, observe os seguintes cuidados antes de colocar em produção:

- Gere segredos aleatórios, fortes e **distintos** (mínimo de 32 caracteres) para `JWT_SECRET`, `CREDENTIAL_NUMBER_SECRET` e `GOOGLE_CALENDAR_TOKEN_SECRET`.
- Defina `DOCS_ENABLED=false` em produção para não expor a interface Swagger (`/docs`) publicamente, se não for necessário.
- Configure `TRUST_PROXY=1` quando a API estiver atrás de proxy reverso para garantir o funcionamento correto do *rate limit* por IP real.
- Utilize **HTTPS** em produção — obrigatório para **PWA**, notificações **Web Push (VAPID)** e callbacks OAuth2 do **Google Agenda**.
- Restrinja `CORS_ORIGIN` exclusivamente aos domínios autorizados do frontend.

---

## Mantenedores

- **Davi Rodrigues da Rocha** — [github.com/DaviRogs](https://github.com/DaviRogs)
- **Daniel Rodrigues da Rocha** — [github.com/DanielRogs](https://github.com/DanielRogs)
