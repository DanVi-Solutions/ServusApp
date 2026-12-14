# Papéis e permissões

O Servus adapta automaticamente os menus, botões e ações disponíveis de acordo com o papel atribuído à credencial e com os ministérios aos quais a pessoa pertence.

Todas as regras de autorização são aplicadas no **backend (API)** — a interface apenas reflete o que o servidor permite.

---

## Hierarquia de papéis

O sistema trabalha com **6 níveis hierárquicos** (5 voltados à operação da igreja e 1 técnico):

| Nível | Código interno | Rótulo na interface | Vínculo com ministérios | Descrição |
| :---: | :------------- | :------------------ | :---------------------- | :-------- |
| **1** | `VOLUNTEER` | **Membro Voluntário** | 1 ministério | Participa das escalas, confirma presença, faz check-in, pede trocas e mantém sua disponibilidade. |
| **2** | `SCHEDULER_MANAGER` | **Responsável das Escalas** | 1 ministério | Tudo do voluntário + monta, edita, publica e preenche as escalas do seu ministério. |
| **3** | `DEPARTMENT_MANAGER` | **Gerente do Ministério** | 1 ministério | Tudo do responsável + gerencia participantes, credenciais, demandas e repertórios do ministério. |
| **4** | `GENERAL_MANAGER` | **Líder Geral** | 1 a 50 ministérios | Supervisiona múltiplos ministérios, cria eventos recorrentes e coordena equipes integradas. |
| **5** | `ADMINISTRATOR` | **Administrador** | Global (sem vínculo fixo) | Administração completa da igreja: ministérios, agenda anual, relatórios, eventos globais e contas. |
| **6** | `DEVELOPER` | **Desenvolvedor** | Global (papel técnico) | Papel reservado à manutenção técnica (como ativar o modo de manutenção e encerrar todas as sessões). Não pode ser atribuído pela UI. |

<div class="svs-video-card svs-video-card--single">
  <div class="svs-video-player">
    <video controls preload="metadata" playsinline poster="../../assets/images/preview-agenda.png">
      <source src="../../assets/videos/Servus%20-%20Tutorial%20do%20Lider%20Geral.mp4" type="video/mp4">
      Seu navegador não suporta a reprodução de vídeo HTML5.
    </video>
  </div>
  <div class="svs-video-body">
    <div class="svs-video-meta">
      <span class="svs-video-tag svs-video-tag--leader">Tutorial em vídeo · Liderança</span>
    </div>
    <h3>Tutorial do Líder Geral</h3>
    <p>
      Veja na prática como o Líder Geral supervisiona múltiplos ministérios, cria eventos recorrentes,
      coordena equipes e acompanha as escalas da igreja.
    </p>
  </div>
</div>

---

## Matriz de permissões por módulo

<div class="svs-legend" aria-label="Legenda da matriz de permissões">
  <div class="svs-legend-item">
    <span class="svs-legend-badge svs-legend-badge--ok">✓</span>
    <span>Permitido para a própria conta ou de forma geral</span>
  </div>
  <div class="svs-legend-item">
    <span class="svs-legend-badge svs-legend-badge--none">—</span>
    <span>Sem permissão para realizar esta ação</span>
  </div>
  <div class="svs-legend-item">
    <span class="svs-legend-badge svs-legend-badge--scope">Seu(s) ministério(s)</span>
    <span>Restrito aos ministérios vinculados à conta</span>
  </div>
  <div class="svs-legend-item">
    <span class="svs-legend-badge svs-legend-badge--all">Todos</span>
    <span>Acesso global a qualquer ministério da igreja</span>
  </div>
</div>

| Ação | Voluntário | Responsável das Escalas | Gerente do Ministério | Líder Geral | Administrador |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Ver e confirmar próprias escalas / check-in | ✓ | ✓ | ✓ | ✓ | ✓ |
| Solicitar, aceitar ou recusar trocas no ministério | ✓ | ✓ | ✓ | ✓ | ✓ |
| Manter própria disponibilidade e ausências | ✓ | ✓ | ✓ | ✓ | ✓ |
| Inscrever-se em escalas abertas (`selfSignup`) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Criar, editar, publicar e preencher escalas | — | Seu ministério | Seu ministério | Seus ministérios | Todos |
| Distribuição automática de voluntários | — | Seu ministério | Seu ministério | Seus ministérios | Todos |
| Visualizar eventos recorrentes | — | ✓ | ✓ | ✓ | ✓ |
| Criar/editar eventos recorrentes dos ministérios | — | — | — | Seus ministérios | Todos |
| Criar/promover eventos recorrentes globais | — | — | — | — | ✓ |
| Cadastrar, editar, desativar e recuperar participantes | — | — | Níveis abaixo\* | Níveis abaixo\* | Todos\*\* |
| Aprovar transferências de ministério | — | — | Ministério de destino | Ministério de destino | Todos |
| Criar e gerenciar ministérios | — | — | — | — | ✓ |
| Criar, editar e publicar eventos na Agenda Anual | — | — | — | — | ✓ |
| Criar demandas no ministério | Seu ministério | Seu ministério | Seu ministério | Seus ministérios | Todos |
| Gerenciar demandas de terceiros no ministério | — | — | Seu ministério | Seus ministérios | Todos |
| Editar repertório de culto (ministério com músicas) | Se confirmado\* | Se confirmado\* | Seu ministério | Seus ministérios | Todos |
| Ver relatórios consolidados da liderança (12 meses) | — | Seu ministério | Seu ministério | Seus ministérios | Todos |
| Visualizar e exportar QR Code oficial de check-in | — | — | — | ✓ | ✓ |
| Redefinir QR Code oficial de check-in | — | — | — | — | ✓ |
| Ativar modo de manutenção do sistema | — | — | — | — | Apenas `DEVELOPER` |
| Encerrar todas as sessões de todos os usuários | — | — | — | — | Apenas `DEVELOPER` |

!!! note "Regras de escopo importantes"
    - **Gestão hierárquica (\*):** um Gerente ou Líder Geral só pode gerenciar credenciais de **nível inferior ao seu** que compartilhem pelo menos um ministério com ele.
    - **Exceção para contas técnicas (\*\*):** o Administrador pode gerenciar qualquer participante da igreja, exceto contas com papel `DEVELOPER`.
    - **Papel mais alto atribuível:** um Gerente do Ministério atribui até `Responsável das Escalas`; um Líder Geral até `Líder Geral`; um Administrador até `Administrador` (ninguém atribui `DEVELOPER`).
    - **Repertório musical (\*):** em ministérios com `hasSongs` ativado, voluntários e responsáveis **confirmados** naquela escala também podem colaborar no repertório do culto.
    - **Escalação de lideranças:** Administradores e Desenvolvedores não são listados para escalação operacional. Um `Líder Geral` pode escalar a si mesmo, e `Administradores` ou `Desenvolvedores` também podem escalar um `Líder Geral` (respeitando disponibilidade, ausências e culto).
    - **Alertas operacionais de escala:** o `Responsável das Escalas` do ministério também recebe os avisos de presença não confirmada e de recusa de voluntário (*"Escala precisa de outra pessoa"*).
    - **Dispositivos conectados e celular principal:** de `VOLUNTEER` até `GENERAL_MANAGER`, há limite de **4 dispositivos** e a gestão fica restrita ao **celular principal**. `ADMINISTRATOR` e `DEVELOPER` **não têm limite** de dispositivos e podem gerenciá-los a partir de **qualquer celular** conectado (computadores permanecem bloqueados).
    - **Configurações (`/settings`):** acessível a `Líder Geral`, `Administrador` e `Desenvolvedor`, exibindo apenas as seções permitidas a cada papel (QR Code de check-in para `Líder Geral`+, redefinição do QR Code para `Administrador`+, manutenção e encerramento global de sessões apenas para `DEVELOPER`).
    - **Relatórios da liderança (`/reports`):** exibem métricas reais (cobertura, confirmação, check-in, recusas, trocas, faltas e saúde da equipe) com snapshots mensais retidos por **12 meses** para `Responsável das Escalas` ou superior (`VOLUNTEER` acessa apenas seu próprio resumo individual e recebe `403` no endpoint consolidado).

---

## Transferência entre ministérios

Quando um voluntário precisa mudar de ministério:

1. A liderança atual (ou um Administrador) solicita a **transferência** na tela de Participantes.
2. Se realizada por um Administrador, a troca pode ser imediata; quando envolve aprovação entre gerentes, fica registrada como **transferência pendente** (`CredentialDepartment.pending = true`).
3. O gerente do ministério de destino recebe uma notificação (`TRANSFER_REQUESTED`) e pode **aprovar** ou **recusar** diretamente pelo painel.
4. O voluntário e quem solicitou são notificados sobre a decisão.

---

## Exclusão de conta e privacidade

Qualquer usuário pode **excluir a própria conta** na tela **Perfil** a qualquer momento (em conformidade com a LGPD):

- O usuário é removido automaticamente das escalas futuras;
- A liderança do ministério recebe um aviso para recompor as vagas afetadas;
- Sessões e inscrições de push são revogados e removidos em cascata.
