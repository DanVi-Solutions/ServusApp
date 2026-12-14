# Changelog

Histórico de versões estáveis do **Servus**, gerado a partir das releases oficiais do repositório.

---

## [1.3.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.2.0...v1.3.0) — 2026-12-14

### Funcionalidades

#### Relatórios da liderança
- Os relatórios deixam de usar dados de exemplo e passam a mostrar métricas reais de cada ministério: cobertura das escalas, confirmação, check-in, recusas, trocas pendentes, faltas e saúde da equipe por participante.
- Disponíveis para Responsável das Escalas, Gerente do Ministério, Líder Geral e Administração (`GET /reports`).
- Os números de cada mês ficam guardados em snapshots por ministério durante **12 meses**, e os meses mais antigos são apagados automaticamente.

#### Eventos de vários dias e subescalas
- Eventos da Agenda Anual, cultos modelo e escalas passam a ter horário de **início e de término**.
- Eventos podem durar **vários dias**, como um congresso de sexta a domingo.
- Escalas de vários dias podem ser divididas em **subescalas por dia** pelo novo interruptor **Dividir em subescalas por dia**, cada uma com a própria equipe.
- Ao mudar as datas de uma escala de vários dias, as subescalas acompanham a mudança, e as que ficam fora do novo período são canceladas.
- Escalas com subescalas ganham um ícone próprio no card.
- A aba **Músicas** agrupa os repertórios por dia.

#### Antecedência por ministério
- A opção "1 hora antes" da Agenda Anual virou uma **antecedência em minutos definida por ministério**, com 60 minutos como padrão.
- Novo seletor de ministérios no evento, com a antecedência de cada um e melhor aproveitamento de espaço no celular.

#### Culto modelo na Agenda Anual
- Ao criar um evento na Agenda Anual, é possível partir de um **culto modelo**: cada horário do dia vira um evento separado, e o formulário mostra quantos eventos serão criados.

#### Prazo de presença
- A confirmação de presença e o check-in ficam liberados até **23:59 do último dia da escala**. Antes, a confirmação era bloqueada assim que a escala começava.
- Enquanto a confirmação ou o check-in estiver pendente, a escala aparece **no topo da lista** em vez de ir para **Escalas anteriores**.
- Em eventos de vários dias cobertos por um único voluntário, o prazo vai até o fim do último dia do evento.

### Melhorias
- **Gavetas padronizadas:** as gavetas de criação e edição de Eventos Anuais, Participantes, Ministérios, Cultos Modelos e Demandas seguem o mesmo visual da gaveta de escalas.
- **Escalas no celular:** nos cards de escalas com subescalas, o botão de publicar vem primeiro, seguido do botão de adicionar subescala e da lista de subescalas.
- **Notificação de check-in:** o texto agora começa informando que o check-in da escala está liberado e depois mostra o horário de início.
- Ajustes de estilo na página de **Participantes**.

### Correções
- Eventos antigos da Agenda Anual com vários horários num mesmo registro são separados em um evento por horário, mantendo as escalas de cada horário.
- Pedidos de troca passam a respeitar o horário de término da escala.
- Vigílias que atravessam a madrugada não são mais tratadas automaticamente como evento de vários dias.
- A situação das subescalas aparece corretamente na Agenda Anual.
- Corrigidos o layout da exportação da agenda em imagem e a exibição/layout da gaveta de detalhes de eventos e cultos.

### Projeto
- README atualizado com as telas da v1.2.0, carrossel animado e suporte bilíngue (PT/EN) para README, Guia de contribuição, Código de Conduta, Política de Segurança e CLA.
- Workflow **Guard Main Branch** atualizado para permitir PRs na `main` também a partir de branches `hotfix/*`.

---

## [1.2.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.1.0...v1.2.0) — 2026-12-11

### Funcionalidades

#### Check-in por QR Code
- O check-in no dia do culto agora pode exigir a leitura, pela câmera do celular, do QR Code oficial exibido na igreja.
- A exigência de QR Code vem ativada por padrão em cada escala e pode ser ligada ou desligada na criação ou edição da escala.
- Computadores ficam bloqueados para leitura do check-in, evitando confirmações remotas.
- Nova seção **QR Code de check-in** em **Configurações**, acessível a Líderes Gerais, Administradores e Desenvolvedores, com exportação em dois formatos: **Banner do Servus** (pronto para imprimir) e **Só o QR Code** (para artes próprias).
- Administradores e Desenvolvedores podem redefinir o QR Code oficial a qualquer momento (com confirmação digitada), invalidando imediatamente o cartaz anterior.

#### Dispositivos conectados e login por QR Code
- Cada conta passa a ter limite de até **4 dispositivos conectados** ao mesmo tempo (Administradores e Desenvolvedores não têm limite).
- Novo login por **QR Code** no computador: basta ler o código na tela de entrada usando o celular principal, conferir o navegador e aprovar sem precisar digitar a credencial.
- Nova tela **Meus dispositivos** no celular para listar aparelhos conectados, ver o último acesso, renomear dispositivos (até 40 caracteres), desconectar aparelhos e gerenciar o **celular principal**.
- Ao entrar em um celular novo, o aplicativo oferece durante os primeiros 10 minutos a opção de torná-lo o celular principal; também é possível transferir o posto diretamente em **Meus dispositivos**.

#### Configurações e sessões
- Nova ação **Encerrar todas as sessões** em **Configurações** (restrita a Desenvolvedores, com confirmação digitada), que desconecta todos os usuários de todos os aparelhos mantendo apenas a sessão atual.

### Melhorias
- **Nova identidade visual da interface:** paleta clara atualizada, remoção de títulos redundantes, diálogos de confirmação padronizados, botões de salvamento com retorno visual e animações de conclusão, gavetas móveis aprimoradas e visualização expansível da equipe nos cards de escala.
- **Agenda Anual:** eventos que já aconteceram agora também podem ser excluídos, sem enviar notificações aos escalados de datas passadas.

### Removido
- Removida a integração de sincronização com o **Google Agenda** do aplicativo, da API, do banco de dados e das variáveis de ambiente.

### Correções
- Administradores e Desenvolvedores agora podem escalar o Líder Geral tanto na API quanto na interface.
- O modo de manutenção agora tem prioridade na validação das requisições e na renovação de sessão, evitando avisos de sessão encerrada enquanto o sistema estiver em manutenção.
- Ajustes de consistência visual em botões, modais de confirmação, escalas, dispositivos e configurações.

### Privacidade
- Política de Privacidade e Termos de Uso atualizados com o uso local da câmera no check-in (sem gravação ou envio de imagens), os dados de sessões/dispositivos e login por QR Code, as regras de uso do QR Code oficial e a remoção do Google Agenda.

### Projeto
- Adicionada proteção no GitHub Actions para permitir Pull Requests na `main` apenas a partir da branch `develop` (ou PR automático do `release-please`), com workflows de lint e build corrigidos para `develop`.

---

## [1.1.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.0.0...v1.1.0) — 2026-12-09

### Funcionalidades

#### Telefone
- O primeiro acesso passa a pedir o número de telefone, que pode ser alterado em **Meu perfil**.
- Explicação de uso: funcionalidades da plataforma, como os avisos pelo WhatsApp que ainda vão chegar.
- O telefone só aparece para a própria pessoa; Administradores e Desenvolvedores não informam telefone.

#### Escalas
- Uma pessoa não pode mais estar em duas escalas (de qualquer ministério) que comecem a menos de **1h40** uma da outra.
- A distribuição automática pula quem já está escalado perto do horário.
- Na seleção manual, quem já está escalado no horário aparece por último, bloqueado e com o aviso *"Já foi escalado no horário"*.
- Ao mudar o horário de uma escala, quem passa a ficar em conflito com outra escala sai dela e é avisado.
- A escolha do substituto usa os mesmos cards da escalação, com a disponibilidade de cada pessoa.

#### Notificações
- Novo aviso **"Check-in liberado"** quando o check-in abre, **10 minutos antes** do início da escala.
- **"Presença não confirmada"** e **"Escala precisa de outra pessoa"** passam a avisar também o **Responsável das Escalas** do ministério.

### Correções
- Ligar ou desligar a antecedência de 1 hora na Agenda Anual agora avisa os escalados do novo horário e pede a confirmação de presença novamente.
- A lista de substitutos não mostra mais pessoas que ainda não fizeram o primeiro acesso (`PENDING`), pois não podiam ser indicadas.
- Textos das notificações ajustados sem marcação de gênero.

### Privacidade
- Política de Privacidade e Termos de Uso atualizados com a coleta do telefone.

---

## 1.0.0 — 2026-12-08

Primeira versão estável do **Servus**, a plataforma web (PWA) para igrejas organizarem escalas, agenda anual e ministérios.

### Acesso e contas
- Entrada sem senha com código de credencial individual emitido pela liderança (`SVS-...`).
- Fluxos de primeiro acesso e recuperação de acesso com códigos temporários.
- Hierarquia de papéis com permissões dedicadas: Administrador, Líder Geral, Gerente do Ministério, Responsável das Escalas e Membro Voluntário.
- Exclusão da própria conta a qualquer momento, com remoção automática das escalas futuras e aviso à liderança.

### Escalas e trocas
- Escalas mensais com fluxo de rascunho e publicação.
- Preenchimento manual, distribuição automática respeitando disponibilidade/culto/ausências e inscrição voluntária em vagas abertas.
- Confirmação de presença e check-in no dia do culto.
- Pedidos de troca com indicação de substituto do próprio ministério.
- Exportação da escala em imagem PNG pronta para compartilhamento.

### Agenda anual e eventos recorrentes
- Página pública da agenda anual (`/agenda-anual`) sem necessidade de login.
- Eventos recorrentes e geração automática das escalas para os ministérios envolvidos.
- Indicação visual em tempo real de eventos realizados, acontecendo agora e em breve.

### Disponibilidade
- Grade semanal por turno (manhã, tarde e noite).
- Escolha do culto de domingo que o voluntário frequenta (com proteção contra conflito).
- Cadastro de ausências e viagens com alerta automático de conflitos.

### Músicas e demandas
- Repertório de cada culto com busca de faixas (Deezer), prévia de áudio de 30s, tom, BPM e letras (LRCLIB), acessível também pela agenda no horário do culto.
- Demandas internas por ministério com prazo, múltiplos responsáveis e filtros.

### Notificações, integrações e aplicativo
- Central de notificações no app (incluindo urgências) e notificações no dispositivo via Web Push.
- Sincronização opcional de escalas com o Google Agenda.
- Gestão de ministérios, participantes e relatórios de participação.
- Aplicativo instalável no celular (PWA), temas claro/escuro, layout responsivo e skeletons de carregamento.
- Política de Privacidade e Termos de Uso alinhados à LGPD.

### Projeto
- Código-fonte publicado sob a licença **PolyForm Noncommercial 1.0.0**.
- Guia de contribuição, Código de Conduta, Política de Segurança e CLA.
- Pipelines de lint e build no GitHub Actions e releases automatizadas com `release-please`.
