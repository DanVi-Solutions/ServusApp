# Política de Segurança

O Servus armazena dados de igrejas e voluntários. Levamos a segurança a sério e agradecemos a quem ajuda a identificar e corrigir falhas de forma responsável.

---

## Versões suportadas

Corrigimos vulnerabilidades de segurança exclusivamente na versão atual da branch **`main`**. Versões antigas e forks não recebem correções.

---

## Como reportar uma vulnerabilidade

!!! danger "Nunca abra uma issue pública"
    **Não reporte vulnerabilidades em issues, Pull Requests ou discussões públicas.** A divulgação antes da correção pode expor dados reais de igrejas e voluntários.

Envie seu relato em privado por um dos canais oficiais:

1. **GitHub Security Advisories (recomendado):** na aba **Security** do repositório `DanVi-Solutions/ServusApp`, clique em **Report a vulnerability**.
2. **E-mail:** `servus.suporte@gmail.com` com o assunto `[SEGURANÇA]`.

### O que incluir no relato

- Descrição da falha e parte do sistema afetada (API, aplicação web ou infraestrutura);
- Passos para reproduzir ou prova de conceito;
- Impacto possível (ex.: acesso a dados de outro ministério ou escalonamento de privilégios);
- Sugestão de correção, se tiver.

---

## Prazos de resposta

| Etapa | Prazo esperado |
| :---- | :------------- |
| Confirmação de recebimento | Até **3 dias úteis** |
| Avaliação inicial e retorno sobre gravidade | Até **10 dias úteis** |
| Correção e publicação | Conforme a gravidade, com atualizações de andamento |

Após a correção publicada, podemos divulgar o caso e dar crédito a quem reportou, caso deseje.

---

## Escopo prioritário

São especialmente relevantes relatos sobre:

- **Acesso e autenticação:** emissão, validação, expiração e recuperação de códigos de credencial, sessões, tokens JWT/refresh, login por QR Code e governança do celular principal;
- **Check-in por QR Code:** validação, cifragem e rotação do QR Code oficial da igreja;
- **Autorização e permissões:** acesso indevido entre papéis (`Role`) ou entre ministérios (`Department`);
- **Privacidade e exposição de dados:** dados de voluntários visíveis para quem não deveria vê-los.

Ficam fora do escopo: ataques de negação de serviço (DoS), spam, engenharia social, testes contra instâncias reais em produção e cenários que exigem acesso físico ao dispositivo da vítima.

---

## Pesquisa de boa-fé

Não tomaremos medidas contra pesquisadores que reportarem falhas de boa-fé seguindo esta política — sem acessar, modificar ou apagar dados de terceiros além do mínimo necessário para demonstrar a falha, e sem prejudicar a disponibilidade do serviço.

---

## Boas práticas para quem hospeda uma instância

Se você mantém uma instância própria do Servus, confira também o guia de [Operação em produção](../implantacao/operacao-producao.md):

- Use segredos aleatórios distintos (`>= 32 caracteres`) para `JWT_SECRET` e `CREDENTIAL_NUMBER_SECRET`;
- Sirva sempre sobre **HTTPS** (obrigatório para PWA, Web Push e acesso à câmera nos leitores de QR Code);
- Restrinja `CORS_ORIGIN` apenas aos domínios do seu frontend;
- Configure `TRUST_PROXY` corretamente atrás de proxy reverso para o rate limit funcionar por IP real;
- Mantenha `DOCS_ENABLED=false` em produção.
