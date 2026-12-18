# Governança do Servus

Este documento descreve como o Projeto é conduzido e como pessoas entram e saem da função de Mantenedor. Ele complementa o [Acordo de Licença de Contribuidor](CLA.md) e usa os mesmos termos definidos nele.

## 1. Papéis

**Titulares** (Daniel Rodrigues da Rocha e Davi Rodrigues da Rocha)
- Recebem as licenças concedidas pelos contribuidores no CLA.
- Decidem sobre licenciamento, relicenciamento, transferência do Projeto e criação de pessoa jurídica.
- Decidem sobre a entrada e a saída de Mantenedores e sobre a admissão de novos Titulares (seção 5).

**Mantenedores**
- Desenvolvem funcionalidades, corrigem bugs e mantêm a documentação.
- Revisam, aprovam e integram Pull Requests, dentro das regras do repositório.
- Participam das discussões técnicas e de prioridade do Projeto.
- Não têm poder de decidir sobre licenciamento, transferência de direitos ou entrada de novos Mantenedores. Podem sugerir, mas a decisão é dos Titulares.

**Contribuidores**
- Qualquer pessoa que envie uma Contribuição. Todos assinam o CLA no primeiro Pull Request.

## 2. Como alguém se torna Mantenedor

1. Os Titulares convidam a pessoa, ou ela pede para ser considerada, e os dois Titulares concordam.
2. A pessoa assina o CLA como contribuidor (se ainda não assinou).
3. Um Titular adiciona o nome e o usuário do GitHub ao arquivo `MAINTAINERS.md` e concede as permissões necessárias no repositório.

A função é de **colaboração**. Ninguém precisa se comprometer com carga mínima de horas, e cada Mantenedor contribui conforme sua disponibilidade e seu conhecimento.

## 3. Como alguém deixa de ser Mantenedor

**Saída voluntária:** o Mantenedor pode sair a qualquer momento, sem justificativa, avisando um Titular por qualquer canal do Projeto. Não há multa, prazo mínimo de permanência nem obrigação de continuar.

**Inatividade:** se o Mantenedor ficar mais de **6 meses** sem atividade no Projeto (commits, revisões ou participação em discussões), os Titulares podem movê-lo para a lista de "Mantenedores eméritos". Eles avisam antes e dão 15 dias para a pessoa responder.

**Remoção pelos Titulares:** os Titulares podem remover um Mantenedor por descumprimento das regras do Projeto, condutas que prejudiquem a comunidade ou o Projeto, ou uso indevido das permissões. Os dois Titulares precisam concordar, e a pessoa é avisada com o motivo.

## 4. O que acontece quando alguém sai

- O nome é removido de `MAINTAINERS.md` (ou movido para a seção de eméritos) e as permissões no repositório são retiradas.
- As Contribuições feitas continuam no Projeto, licenciadas aos Titulares nos termos do CLA, como as de qualquer contribuidor.
- A pessoa continua autora e titular dos direitos sobre o que escreveu, conforme a cláusula 5 do CLA, e pode continuar contribuindo como contribuidor comum.
- Como o Mantenedor não recebe licença própria, não há nada a revogar nem a devolver.
- O crédito pelo trabalho feito permanece no histórico do repositório e na lista de eméritos, se a pessoa assim desejar.

## 5. Como alguém se torna Titular, e como deixa de ser

A promoção de um Mantenedor a Titular é excepcional e exige:

1. a concordância de **todos** os Titulares existentes;
2. a assinatura de um **Termo de Admissão de Titular** por todos os Titulares e pela pessoa admitida;
3. a atualização do `MAINTAINERS.md`.

A saída de um Titular segue o que estiver previsto no respectivo Termo de Admissão (saída voluntária, inatividade, remoção por justa causa e outras hipóteses). Enquanto o Termo não for assinado, a pessoa continua apenas como Mantenedor, função que pode ser desfeita conforme as seções 3 e 4.

## 6. Como as decisões são tomadas

- Decisões técnicas do dia a dia são tomadas pelos Mantenedores por consenso, em Pull Requests e issues.
- Se não houver consenso, os Titulares decidem.
- Decisões sobre licenciamento, relicenciamento, transferência de direitos, criação de empresa, admissão de Titulares e entrada ou remoção de Mantenedores são dos Titulares. Com dois Titulares, os dois devem concordar. Com três ou mais, valem as regras de votação do Termo de Admissão, e, na falta delas, a **unanimidade** para relicenciamento, transferência de direitos, criação de empresa e admissão de Titulares, e a **maioria** para o restante.

## 7. Alterações neste documento

Os Titulares podem alterar este documento, avisando os Mantenedores com antecedência razoável. Alterações neste documento e no `MAINTAINERS.md` não exigem nova versão do CLA, desde que não mudem os direitos concedidos pelos contribuidores. Mudanças no CLA seguem a cláusula 10 dele.