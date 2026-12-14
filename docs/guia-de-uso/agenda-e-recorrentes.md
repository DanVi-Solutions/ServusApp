# Agenda anual e eventos recorrentes

O Servus conecta o calendário anual da igreja diretamente às escalas dos ministérios, eliminando retrabalho e garantindo que toda a igreja saiba o que vai acontecer no ano.

![Agenda anual pública no Servus](../assets/images/preview-agenda.png)

---

## Agenda anual pública

A agenda anual fica acessível em **`/agenda-anual`**, **sem necessidade de login**. Qualquer membro ou visitante pode consultar:

- eventos publicados do ciclo atual;
- datas, horários de **início e término** (incluindo **eventos de vários dias**, como conferências de sexta a domingo), local e descrição;
- indicação visual em tempo real de eventos **realizados**, **acontecendo agora** e **em breve** (com situação atualizada das subescalas);
- acesso direto ao **repertório do culto** no horário do evento (quando houver músicas cadastradas).

### Ciclos da agenda anual

- Cada ciclo vai de **1º de janeiro** até o **primeiro domingo de janeiro do ano seguinte**.
- O próximo ano é liberado automaticamente **14 dias antes do fim de novembro** (17 de novembro), permitindo à administração planejar o ano seguinte com folga.
- Eventos de ciclos anteriores já encerrados são limpos automaticamente pela rotina em background.

---

## Como a Agenda gera escalas automaticamente

Ao criar ou editar um evento na **Agenda Anual** (função de `Administrador`):

1. Defina **nome**, **datas e horários de início e término** (`startsAt` e `endsAt`, inclusive eventos de vários dias), **horários** (`times`), **local** e **descrição** — ou parta diretamente de um **culto modelo** (cada horário do dia gera um evento separado, com prévia da quantidade de eventos que será criada).
2. No novo seletor de **ministérios**, marque quais participarão e ajuste a **antecedência em minutos de cada ministério** (`leadMinutes`, com `60` minutos como padrão no lugar da antiga chave única de 1 hora). Ao alterar a antecedência de um evento que já possui escalas geradas, os voluntários escalados são avisados do novo horário e a confirmação de presença é solicitada novamente.
3. Publique o evento (`published: true`).

Assim que a data do evento entra na **janela editável de escalas**, o job automático do Servus (`startAgendaJobs`, executado a cada 5 minutos) cria automaticamente as escalas em rascunho para cada ministério vinculado (aplicando sua respectiva antecedência em minutos) — sem duplicar slots já sincronizados (`syncedSlots`). Eventos antigos com múltiplos horários em um mesmo registro são separados em um evento por horário preservando suas escalas.

### Exclusão de eventos da agenda

A administração também pode excluir eventos da Agenda Anual (incluindo eventos que **já aconteceram**):

- **Eventos futuros:** apaga o evento e as escalas geradas por ele, avisando apenas os voluntários que estavam escalados em datas futuras.
- **Eventos passados:** apaga o registro e suas escalas sem disparar nenhuma notificação.

---

## Eventos recorrentes

Além de eventos pontuais da Agenda Anual, a igreja tem cultos e reuniões que se repetem toda semana (como Culto de Domingo, Culto de Quarta ou Ensaio Geral).

Na tela **Eventos Recorrentes**, a liderança cadastra modelos contendo:

- **Nome e descrição**;
- **Dia da semana** (`weekday`);
- **Horários de início e término** (`times` e `endTimes`, podendo ter vários horários no mesmo dia);
- **Escopo:**
  - **Por ministério:** criado por `Líder Geral` ou `Administrador` para ministérios específicos.
  - **Global (`isGlobal: true`):** criado ou promovido por `Administrador` para todos os ministérios.

### Aplicando um evento recorrente

Ao clicar em **Utilizar evento recorrente** (`POST /recurring-events/:id/apply`):

- o Servus gera automaticamente todas as ocorrências do evento dentro do **período liberado de escalas**;
- graças à restrição única `(recurringEventId, departmentId, scheduleAt)`, aplicar o evento novamente é seguro e **nunca duplica** escalas já criadas.

!!! tip "Promover para todos os ministérios"
    Um Administrador pode promover um evento recorrente de ministério para **global** a qualquer momento, tornando-o disponível para toda a igreja.
