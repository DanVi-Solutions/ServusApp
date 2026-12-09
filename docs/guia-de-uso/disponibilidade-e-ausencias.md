# Disponibilidade e ausências

Um dos pilares do Servus é **respeitar a rotina de cada voluntário**. Em vez de descobrir em cima da hora que alguém trabalha à noite ou vai viajar no feriado, cada pessoa mantém sua própria disponibilidade atualizada — e o sistema usa esses dados na montagem manual e automática das escalas.

![Minha disponibilidade no Servus](../assets/images/preview-availability.png)

---

## 1. Rotina semanal por turno

Na tela **Disponibilidade**, você marca em quais dias da semana e turnos pode servir:

- **Dias:** Domingo a Sábado (`SUNDAY` a `SATURDAY`).
- **Turnos:** **Manhã**, **Tarde** e **Noite**.

Sempre que um responsável monta ou distribui escalas, o Servus cruza o dia e o horário do culto/evento com essa grade semanal para sugerir apenas quem realmente pode servir naquele turno.

---

## 2. Culto de domingo preferido

Servir na igreja não deve impedir o voluntário de participar do culto como membro. Por isso, você pode informar qual **culto de domingo** costuma frequentar:

| Opção | Horário do culto | Janela protegida contra conflito |
| :---- | :--------------- | :------------------------------- |
| **Domingo 08h15** (`SUNDAY_0815`) | 08:15 – 10:00 | 07:15 – 10:00 |
| **Domingo 10h30** (`SUNDAY_1030`) | 10:30 – 12:00 | 09:30 – 12:00 |
| **Domingo 18h00** (`SUNDAY_1800`) | 18:00 – 20:00 | 17:00 – 20:00 |

!!! tip "Proteção automática de 1 hora antes"
    O Servus considera conflito qualquer escala que comece entre **60 minutos antes do início** e o **término** do seu culto preferido, garantindo tempo para chegar e participar com tranquilidade.

---

## 3. Períodos de ausência (Indisponibilidades)

Vai viajar, fazer prova ou tem um compromisso familiar em uma data específica? Cadastre uma **ausência** informando:

- **Início** (`startAt`);
- **Término** (`endAt`);
- **Motivo** (opcional, visível para a liderança do ministério).

### Detecção automática de conflitos

Se você cadastrar uma ausência em uma data em que **já está escalado**:

1. O Servus detecta o conflito automaticamente;
2. A liderança do ministério recebe uma notificação de conflito (`UNAVAILABILITY_CONFLICT`) para poder ajustar a escala com antecedência;
3. A escala continua exigindo troca ou substituição até ser resolvida.

---

## Lembrete mensal automático

Para evitar que a grade semanal fique desatualizada de um mês para o outro, o Servus envia um **lembrete automático** (`AVAILABILITY_UPDATE_REMINDER`) **7 dias antes do final de cada mês** (a partir das 09h no fuso horário da igreja), convidando os voluntários a revisarem turnos e ausências antes da abertura das escalas do próximo mês.
