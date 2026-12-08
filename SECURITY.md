# Política de Segurança

O Servus guarda dados de igrejas e voluntários. Levamos a segurança a sério e agradecemos a quem nos ajuda a encontrar e corrigir falhas de forma responsável.

## Versões suportadas

Corrigimos falhas de segurança apenas na versão atual da branch `main`. Versões antigas e forks não recebem correções.

## Como reportar uma vulnerabilidade

> [!CAUTION]
> **Não reporte vulnerabilidades em issues, Pull Requests ou discussões públicas.** A divulgação antes da correção pode expor dados reais de igrejas e voluntários.

Reporte em privado por um destes canais:

1. **GitHub (recomendado):** na aba **Security** do repositório, clique em **Report a vulnerability**.
2. **E-mail:** **servus.suporte@gmail.com**, com o assunto `[SEGURANÇA]`.

Inclua, sempre que possível:

- a descrição da falha e a parte do sistema afetada (API, aplicação web ou infraestrutura);
- os passos para reproduzir ou uma prova de conceito;
- o impacto possível (por exemplo, acesso a dados de outro ministério ou ganho de permissões);
- uma sugestão de correção, se você tiver.

## O que acontece depois

| Etapa                                         | Prazo                                                    |
| :-------------------------------------------- | :------------------------------------------------------- |
| Confirmação de recebimento                    | até 3 dias úteis                                         |
| Avaliação inicial e retorno sobre a gravidade | até 10 dias úteis                                        |
| Correção                                      | conforme a gravidade, com atualizações sobre o andamento |

Depois da correção publicada, podemos divulgar o caso e dar crédito a quem o reportou, se a pessoa quiser. Pedimos que você não divulgue a falha antes disso.

## Escopo

São especialmente relevantes os relatos sobre:

- **Acesso:** emissão, validação e recuperação dos códigos de credencial, sessões e tokens;
- **Permissões:** acesso indevido entre papéis ou entre ministérios;
- **Integração com o Google Agenda:** fluxo de autorização e armazenamento dos tokens;
- **Exposição de dados pessoais:** informações de voluntários visíveis para quem não deveria vê-las.

Ficam fora do escopo: ataques de negação de serviço (DoS), spam, engenharia social, testes que afetem dados ou a disponibilidade de instâncias reais em produção e falhas que dependem de acesso físico ao dispositivo da vítima.

## Pesquisa de boa-fé

Não tomaremos medidas contra quem pesquisar e reportar falhas de boa-fé, seguindo esta política: sem acessar, alterar ou apagar dados de terceiros além do necessário para demonstrar a falha, e sem prejudicar o funcionamento do serviço.

## Para quem hospeda o Servus

Se você roda uma instância própria:

- Gere segredos aleatórios, fortes e diferentes entre si (no mínimo 32 caracteres) para `JWT_SECRET`, `CREDENTIAL_NUMBER_SECRET` e `GOOGLE_CALENDAR_TOKEN_SECRET`.
- Use HTTPS. Ele é obrigatório para instalar o PWA, enviar notificações e conectar o Google Agenda.
- Restrinja `CORS_ORIGIN` aos domínios do seu frontend.
- Defina `TRUST_PROXY` quando a API estiver atrás de um proxy reverso, para que o limite de requisições use o IP real.
- Mantenha a documentação da API (`DOCS_ENABLED`) desligada em produção. Esse já é o padrão.
