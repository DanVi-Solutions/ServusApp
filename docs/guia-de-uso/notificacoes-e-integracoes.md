# Notificações e integrações

Para que ninguém esqueça de uma escala ou perca um pedido de troca, o Servus combina **notificações dentro do aplicativo**, **Web Push no celular/desktop** e **sincronização automática com o Google Agenda**.

---

## Central de notificações

Todas as movimentações relevantes geram avisos na central de notificações do Servus (com textos neutros, sem marcação de gênero), contador de não lidas, painel de **urgências** e links diretos para a tela correspondente.

!!! info "Sobre avisos pelo WhatsApp"
    O número de telefone coletado no primeiro acesso (e editável em **Meu perfil**) prepara a sua conta para receber avisos da plataforma também pelo **WhatsApp** em atualizações futuras. Por privacidade, o telefone fica visível apenas para você.

### Principais eventos notificados

| Categoria | Eventos |
| :-------- | :------ |
| **Escalas** | Escalado em evento, removido da escala (inclusive por conflito de horário), escala alterada/cancelada, lembrete 24h antes, **"Check-in liberado"** (10 minutos antes da escala), abertura de vagas por auto-inscrição, abertura de novo ciclo mensal, recusa de voluntário e presença não confirmada no início da escala (ambos avisam também o **Responsável das Escalas**). |
| **Trocas** | Pedido de substituição recebido, aceito, recusado ou cancelado. |
| **Disponibilidade** | Conflito detectado com ausência cadastrada e lembrete mensal de atualização (7 dias antes do fim do mês). |
| **Demandas** | Demanda atribuída, removida, editada, concluída, reaberta ou excluída. |
| **Conta e ministério** | Pedido ou recusa de transferência de ministério, mudança de ministério e alteração de papel. |

### Retenção automática

Para manter a caixa limpa, a rotina de limpeza remove automaticamente:

- notificações já **lidas** há mais de **15 dias**;
- notificações ligadas a uma escala que já aconteceu há mais de **24 horas**;
- qualquer notificação com mais de **60 dias**.

---

## Notificações no dispositivo (Web Push)

Mesmo com o navegador fechado, o Servus pode entregar avisos diretamente na barra de notificações do celular ou computador.

### Como ativar

1. Acesse a tela **Perfil** no Servus.
2. Na seção **Notificações no dispositivo**, clique em **Ativar neste dispositivo**.
3. Autorize a permissão de notificações exibida pelo navegador.
4. Opcionalmente, clique em **Enviar notificação de teste** para confirmar que o aparelho está recebendo normalmente.

!!! note "Requisitos para Web Push"
    - A instância precisa rodar sobre **HTTPS** (em desenvolvimento local, `localhost` também é permitido).
    - No **iPhone / iPad**, é obrigatório instalar o Servus na **Tela de Início** pelo Safari antes de ativar as notificações.
    - A inscrição fica vinculada à sessão atual: ao encerrar a sessão ou sair do dispositivo, o envio de push para aquele aparelho é interrompido automaticamente.

---

## Sincronização com o Google Agenda

Cada voluntário pode conectar sua conta Google para que suas escalas publicadas apareçam automaticamente na sua agenda pessoal.

### Como conectar

1. Abra a tela **Perfil** no Servus.
2. Na seção **Google Agenda**, clique em **Conectar Google Agenda**.
3. Faça login na sua conta Google e autorize o acesso aos eventos do calendário (`calendar.events`).
4. Ao retornar para o Servus, a sincronização ficará ativa imediatamente.

### O que é sincronizado

- Quando você é **escalado em um evento publicado**, o Servus cria o evento na sua agenda (`<Nome do evento> — <Ministério>`), com duração padrão configurável (padrão: 2 horas).
- Quando a escala muda de horário, nome ou descrição, o evento no Google Agenda é **atualizado automaticamente**.
- Quando você é removido, recusa ou conclui uma troca com outro colega, o evento é **removido da sua agenda** (e criado na agenda do substituto, se ele também tiver o Google Agenda conectado).
- Você pode **pausar/reativar** a sincronização ou **desconectar** sua conta Google a qualquer momento no **Perfil** (o que revoga os tokens junto ao Google).
