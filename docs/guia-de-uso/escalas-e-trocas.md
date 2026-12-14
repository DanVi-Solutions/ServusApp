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
- **Publicada (`published: true`):** fica visível para todos os membros do ministério e envia notificações aos escalados (`SCHEDULE_ASSIGNED`).

---

## Horários, eventos de vários dias e subescalas

Toda escala agora registra **horário de início e de término** (`scheduleAt` e `endsAt`) e pode abranger **vários dias** (como um congresso ou conferência de sexta a domingo):

- **Divisão em subescalas por dia:** em escalas de vários dias, o interruptor **Dividir em subescalas por dia** cria automaticamente **subescalas diárias**, cada uma com sua própria equipe escalada (sem exigir que a mesma equipe cubra todos os dias).
- **Acompanhamento de datas:** se a liderança alterar as datas da escala principal, as subescalas acompanham o deslocamento automaticamente, e as que ficarem fora do novo período são canceladas.
- **Identificação visual e celular:** cards de escalas com subescalas exibem um ícone próprio de **multi-escala**; no celular, o botão **Publicar** aparece em destaque primeiro, seguido do botão de adicionar subescala e da lista das subescalas.
- **Vigílias na madrugada:** cultos que atravessam a meia-noite (ex.: `22:00` às `02:00`) respeitam o término real sem serem tratados automaticamente como eventos de vários dias.

---

## Três formas de preencher uma escala

### 1. Preenchimento manual
Ao selecionar uma escala, o responsável vê os membros do ministério ordenados com indicações claras de **disponibilidade**, **conflito de culto de domingo**, **ausência cadastrada** ou **conflito de horário** com outra escala. Quem já está escalado no mesmo período aparece por último, bloqueado com o aviso **"Já foi escalado no horário"**.

- **Escalação do Líder Geral:** além de o próprio `Líder Geral` poder se escalar, `Administradores` e `Desenvolvedores` também podem escalar um `Líder Geral` (respeitando sua disponibilidade, ausências e culto de domingo). `Administradores` e `Desenvolvedores` nunca são escalados.
- **Visualização da equipe no card:** nos cards da escala, a equipe pode ser expandida diretamente para conferir os avatares, os status individuais (confirmado, presente, a confirmar, em troca ou não vai) e acionar substituições rápidas.

### 2. Distribuição automática (`auto-assign`)
A liderança pode abrir o painel de **Distribuição automática** para preencher várias escalas de uma só vez. O algoritmo respeita:

- a disponibilidade semanal por turno do voluntário;
- os períodos de indisponibilidade/viagem cadastrados;
- o culto de domingo que a pessoa frequenta (evitando escalar durante o culto preferido ou na hora anterior);
- a regra de conflito de **1h40**, pulando quem já está escalado perto do horário (em qualquer ministério);
- o equilíbrio na carga de escalas entre os membros do ministério.

### 3. Inscrição voluntária (`selfSignup`)
Ao marcar uma escala como **aberta para inscrição** e informar a quantidade de vagas (`volunteersNeeded`):

- os membros do ministério recebem uma notificação (`SELF_SIGNUP_OPENED`);
- a escala aparece na lista de **vagas abertas**;
- qualquer voluntário elegível (e sem conflito de 1h40 com outra escala) pode se inscrever ou cancelar a inscrição com um clique até preencher as vagas.

### Regra de conflito entre escalas (intervalo mínimo de 1h40)

Para evitar que um mesmo voluntário seja escalado em dois lugares simultaneamente (inclusive entre ministérios diferentes quando atua um Líder Geral), uma mesma pessoa **não pode** estar em duas escalas que comecem a menos de **1h40 (100 minutos)** uma da outra:

- **Seleção manual, auto-inscrição e trocas:** o servidor bloqueia a escalação com conflito de horário (`409 Conflict`).
- **Mudança de horário de uma escala:** se o responsável alterar o horário de uma escala e algum membro passar a conflitar com outra escala sua, essa pessoa **sai automaticamente** da escala alterada e recebe uma notificação para que o responsável faça a reescala manual se necessário.

---

## Confirmação de presença, recusa e check-in

Depois que a escala é publicada, cada voluntário escalado tem três ações principais:

| Ação | Quando usar | Efeito |
| :--- | :---------- | :----- |
| **Confirmar presença** | Ao receber a escala ou até **23:59 do último dia** | Marca `confirmedAt` na escala (não bloqueia mais ao iniciar o culto). Se o ministério tiver músicas, libera colaboração no repertório daquele culto. |
| **Avisar que não vai (Recusar)** | Quando não puder servir e não tiver substituto imediato | Marca o status como `DECLINED`, notifica a liderança — incluindo o **Responsável das Escalas** — (`ASSIGNMENT_DECLINED`) e libera a substituição rápida. |
| **Fazer check-in** | A partir de **10 minutos antes** do início até as **23:59 do último dia** | Registra `checkedInAt` (exigindo leitura do QR Code oficial pela câmera do celular quando `Exigir QR Code no check-in` estiver ativo), alimentando os relatórios do ministério. |

!!! info "Prazo, ordem na lista e avisos automáticos"
    - **Pendências sempre no topo:** enquanto a confirmação ou o check-in estiver pendente (até `23:59` do último dia da escala — inclusive em eventos de vários dias com um único voluntário), a escala permanece **no topo da lista** em vez de ir para **Escalas anteriores**. Escalas que terminam exatamente à `00:00` fecham às `23:59` do mesmo dia.
    - **24 horas antes da escala:** cada voluntário escalado recebe um lembrete automático (`SCHEDULE_REMINDER`).
    - **10 minutos antes da escala:** quando o check-in abre, quem ainda não fez recebe a notificação informando que o **check-in da escala está liberado**, seguida do horário de início (`CHECK_IN_REMINDER`).
    - **No início da escala:** se algum voluntário ainda não confirmou presença, a liderança e o **Responsável das Escalas** do ministério recebem um alerta automático (`PRESENCE_NOT_CONFIRMED`).

### Check-in por QR Code

Para garantir que a presença seja registrada de fato no local do culto, o check-in utiliza um **QR Code oficial único da igreja**:

1. **Configuração por escala (`requireCheckInQr`):** ao criar ou editar uma escala, a opção **Exigir QR Code no check-in** vem ativada por padrão (`true`). A liderança pode desmarcá-la em escalas específicas em que a leitura presencial não se aplique.
2. **Como o voluntário faz o check-in:**
   - Confirmar presença ou responder até as **23:59 do último dia da escala** e, a partir de **10 minutos antes** do início até esse mesmo prazo, tocar em **Fazer check-in** no **celular**.
   - Se a escala exigir QR Code, toque em **Avançar**, autorize a câmera e aponte para o cartaz oficial exibido na igreja.
   - Assim que o código oficial é validado, o Servus registra a presença e exibe a confirmação na tela.
3. **Bloqueio em computadores:** computadores e notebooks são bloqueados para fazer check-in por QR Code, evitando confirmações remotas.

!!! info "Privacidade no uso da câmera"
    A leitura do QR Code acontece localmente no próprio celular: o aplicativo extrai apenas o código lido, **não grava fotos nem vídeos** e **não envia imagens** para nenhum servidor. A câmera só liga após você tocar em **Avançar** e conceder permissão, sendo desligada imediatamente ao concluir ou fechar a tela.

#### Gestão e impressão do cartaz oficial (Liderança)

O QR Code de check-in é único para toda a igreja e vale para todos os ministérios e escalas até ser redefinido. Em **Menu da foto → Configurações → QR Code de check-in**:

- **`Líder Geral`, `Administrador` e `Desenvolvedor`** podem visualizar o código atual e baixar dois arquivos PNG prontos:
  - **Banner do Servus** (`servus-banner-check-in.png`): cartaz completo (`1240 × 1754 px`) com instruções e a identidade visual do Servus, pronto para imprimir e fixar na igreja.
  - **Só o QR Code** (`servus-qrcode-check-in-puro.png`): apenas o código em alta resolução (`1024 × 1024 px`) sobre fundo branco para usar em artes próprias da igreja.
- **`Administrador` e `Desenvolvedor`** podem clicar em **Redefinir QR Code** (digitando `REDEFINIR` para confirmar). Ao redefinir, o código anterior **deixa de funcionar imediatamente** e o cartaz exibido na igreja precisa ser substituído — útil caso o código tenha sido fotografado ou compartilhado fora do templo.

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
        S->>S: Atualiza a escala
        S-->>V: Notifica troca concluída (CHANGE_REQUEST_ACCEPTED)
    else Colega recusa
        C->>S: Recusa substituição
        S-->>V: Notifica recusa (CHANGE_REQUEST_REJECTED)
    end
```

- O voluntário também pode **cancelar** um pedido de troca pendente antes de o colega responder (`CHANGE_REQUEST_CANCELLED`).
- Pedidos de troca respeitam o **horário de término** (`endsAt`) da escala.
- A lista de substituição usa os mesmos cards visuais da escalação (mostrando a disponibilidade de cada colega e bloqueando quem já tem outra escala a menos de 1h40).
- Participantes que ainda não concluíram o primeiro acesso (`PENDING`) não aparecem como opções de substituição.

---

## Exportação da escala em imagem (PNG)

A liderança pode gerar uma **imagem PNG pronta para compartilhamento** da escala do mês direto no navegador (ideal para enviar em grupos informativos da igreja ou imprimir no mural), já formatada com a identidade visual do Servus.

---

## Relatórios de participação

A tela **Relatórios** (`/reports`) oferece indicadores claros da rotina no ministério, adaptando-se automaticamente ao papel de quem acessa:

![Tela de relatórios de participação no Servus](../assets/images/preview-reports.png)

- **Visão individual (todos os participantes):** apresenta a **taxa de confirmação** de presença, a **disponibilidade semanal** configurada, o total de **escalas no ciclo**, o gráfico de **Escalas por mês** e a distribuição de **Turnos semanais** (manhã, tarde e noite).
- **Visão de liderança (`Responsável das Escalas`, `Gerente do Ministério`, `Líder Geral` e `Administrador`):** exibe indicadores reais do ministério sem dados simulados — **cobertura das escalas**, **confirmações**, **check-ins realizados**, **recusas**, **trocas pendentes**, **faltas** (*no-shows*), gargalos de disponibilidade, equilíbrio de carga e saúde da equipe por participante.
- **Histórico mensal de 12 meses:** os indicadores consolidados de cada mês são preservados em snapshots mensais por ministério durante **12 meses** (antes da limpeza automática de ciclos), removendo meses mais antigos automaticamente.
