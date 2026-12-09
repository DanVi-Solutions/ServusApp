# Escalas e trocas

O módulo de **Escalas** é o coração do Servus. Ele conecta a rotina de cada voluntário às datas dos cultos e eventos da igreja, organizando todo o ciclo — do rascunho até o check-in no dia do culto.

![Escala do mês no Servus](../assets/images/preview-schedules.png)

---

## Janela e ciclos de escala

Para manter a operação organizada e evitar escalas criadas com antecedência excessiva (ou editadas no passado), o Servus trabalha com **janelas de ciclo**:

- **Liberação do próximo ciclo:** acontece automaticamente **14 dias antes do fim do mês** (respeitando o fuso horário configurado em `APP_TIME_ZONE`).
- **Alcance da janela:** permite montar e editar escalas da data atual até o **primeiro domingo de dois meses à frente**.
- **Aviso automático:** quando um novo ciclo abre, o sistema notifica automaticamente todos os responsáveis de escala e gerentes (`SCHEDULE_CYCLE_OPENED`).
- **Limpeza automática:** escalas de ciclos anteriores já encerrados são removidas periodicamente por uma rotina em background.

---

## Rascunho vs. Publicado

Toda escala nasce como **rascunho** (`published: false`) ou já pode ser publicada quando pronta:

- **Rascunho:** visível apenas para quem gerencia escalas daquele ministério (`Responsável das Escalas`, `Gerente do Ministério`, `Líder Geral`, `Administrador`). Permite montar e testar combinações sem disparar avisos precipitados.
- **Publicada (`published: true`):** fica visível para todos os membros do ministério, envia notificações aos escalados (`SCHEDULE_ASSIGNED`) e passa a sincronizar com o Google Agenda de quem ativou a integração.

---

## Três formas de preencher uma escala

### 1. Preenchimento manual
Ao selecionar uma escala, o responsável vê os membros do ministério ordenados com indicações claras de **disponibilidade**, **conflito de culto de domingo**, **ausência cadastrada** ou **conflito de horário** com outra escala.

### 2. Distribuição automática (`auto-assign`)
A liderança pode abrir o painel de **Distribuição automática** para preencher várias escalas de uma só vez. O algoritmo respeita:

- a disponibilidade semanal por turno do voluntário;
- os períodos de indisponibilidade/viagem cadastrados;
- o culto de domingo que a pessoa frequenta (evitando escalar durante o culto preferido ou na hora anterior);
- o equilíbrio na carga de escalas entre os membros do ministério.

### 3. Inscrição voluntária (`selfSignup`)
Ao marcar uma escala como **aberta para inscrição** e informar a quantidade de vagas (`volunteersNeeded`):

- os membros do ministério recebem uma notificação (`SELF_SIGNUP_OPENED`);
- a escala aparece na lista de **vagas abertas**;
- qualquer voluntário elegível pode se inscrever (ou cancelar a inscrição) com um clique até preencher as vagas.

---

## Confirmação de presença, recusa e check-in

Depois que a escala é publicada, cada voluntário escalado tem três ações principais:

| Ação | Quando usar | Efeito |
| :--- | :---------- | :----- |
| **Confirmar presença** | Assim que receber a escala ou o lembrete de 24h | Marca `confirmedAt` na escala. Se o ministério tiver músicas, libera colaboração no repertório daquele culto. |
| **Avisar que não vai (Recusar)** | Quando não puder servir e não tiver substituto imediato | Marca o status como `DECLINED`, notifica a liderança (`ASSIGNMENT_DECLINED`) e libera o fluxo rápido de substituição pelo responsável. |
| **Fazer check-in** | No dia/horário do culto | Registra `checkedInAt`, alimentando o acompanhamento de presença e os relatórios do ministério. |

!!! info "Avisos automáticos de presença"
    - **24 horas antes da escala:** cada voluntário escalado recebe um lembrete automático (`SCHEDULE_REMINDER`).
    - **No início da escala:** se algum voluntário ainda não confirmou presença, a liderança do ministério recebe um alerta automático (`PRESENCE_NOT_CONFIRMED`).

---

## Pedidos de troca entre voluntários

Se um imprevisto acontecer depois de ser escalado, o voluntário não precisa mandar mensagem no grupo da igreja:

```mermaid
sequenceDiagram
    actor V as Voluntário escalado
    participant S as Servus
    actor C as Colega substituto

    V->>S: Solicita troca indicando colega do ministério
    S-->>C: Envia notificação (CHANGE_REQUEST_RECEIVED)
    alt Colega aceita
        C->>S: Aceita substituição
        S->>S: Atualiza a escala e sincroniza Google Agenda
        S-->>V: Notifica troca concluída (CHANGE_REQUEST_ACCEPTED)
    else Colega recusa
        C->>S: Recusa substituição
        S-->>V: Notifica recusa (CHANGE_REQUEST_REJECTED)
    end
```

- O voluntário também pode **cancelar** um pedido de troca pendente antes de o colega responder (`CHANGE_REQUEST_CANCELLED`).
- Apenas colegas elegíveis do **mesmo ministério** aparecem como opções de substituição.

---

## Exportação da escala em imagem (PNG)

A liderança pode gerar uma **imagem PNG pronta para compartilhamento** da escala do mês direto no navegador (ideal para enviar em grupos informativos da igreja ou imprimir no mural), já formatada com a identidade visual do Servus.
