# Agenda anual e eventos recorrentes

O Servus conecta o calendário anual da igreja diretamente às escalas dos ministérios, eliminando retrabalho e garantindo que toda a igreja saiba o que vai acontecer no ano.

![Agenda anual pública no Servus](../assets/images/preview-agenda.png)

---

## Agenda anual pública

A agenda anual fica acessível em **`/agenda-anual`**, **sem necessidade de login**. Qualquer membro ou visitante pode consultar:

- eventos publicados do ciclo atual;
- datas, horários (inclusive eventos com múltiplos horários no mesmo dia), local e descrição;
- indicação visual em tempo real de eventos **realizados**, **acontecendo agora** e **em breve**;
- acesso direto ao **repertório do culto** no horário do evento (quando houver músicas cadastradas).

### Ciclos da agenda anual

- Cada ciclo vai de **1º de janeiro** até o **primeiro domingo de janeiro do ano seguinte**.
- O próximo ano é liberado automaticamente **14 dias antes do fim de novembro** (17 de novembro), permitindo à administração planejar o ano seguinte com folga.
- Eventos de ciclos anteriores já encerrados são limpos automaticamente pela rotina em background.

---

## Como a Agenda gera escalas automaticamente

Ao criar ou editar um evento na **Agenda Anual** (função de `Administrador`):

1. Defina **nome**, **data**, **horários** (`times`, ex.: `08:15`, `10:30`, `18:00`), **local** e **descrição**.
2. Selecione quais **ministérios** participarão daquele evento.
3. Opcionalmente, marque **Antecipar escalas em 1 hora** (`advanceSchedulesByOneHour`) — muito útil quando a equipe precisa chegar 1h antes da abertura oficial do evento (por exemplo, som, mídia ou recepção). Ao ligar ou desligar essa opção em um evento que já possui escalas geradas, os voluntários escalados são avisados sobre o novo horário e a confirmação de presença é solicitada novamente.
4. Publique o evento (`published: true`).

Assim que a data do evento entra na **janela editável de escalas**, o job automático do Servus (`startAgendaJobs`, executado a cada 5 minutos) cria automaticamente as escalas em rascunho para cada ministério vinculado e para cada horário configurado — sem duplicar slots já sincronizados (`syncedSlots`).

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
- **Horários** (`times`, podendo ter vários horários no mesmo dia);
- **Escopo:**
  - **Por ministério:** criado por `Líder Geral` ou `Administrador` para ministérios específicos.
  - **Global (`isGlobal: true`):** criado ou promovido por `Administrador` para todos os ministérios.

### Aplicando um evento recorrente

Ao clicar em **Utilizar evento recorrente** (`POST /recurring-events/:id/apply`):

- o Servus gera automaticamente todas as ocorrências do evento dentro do **período liberado de escalas**;
- graças à restrição única `(recurringEventId, departmentId, scheduleAt)`, aplicar o evento novamente é seguro e **nunca duplica** escalas já criadas.

!!! tip "Promover para todos os ministérios"
    Um Administrador pode promover um evento recorrente de ministério para **global** a qualquer momento, tornando-o disponível para toda a igreja.
