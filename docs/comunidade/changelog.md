# Changelog

Histórico de versões estáveis do **Servus**, gerado a partir das releases oficiais do repositório.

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
