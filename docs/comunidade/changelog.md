# Changelog

Histórico de versões estáveis do **Servus**, gerado a partir das releases oficiais do repositório.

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
