# Changelog

## [1.1.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.0.0...v1.1.0) (2026-12-09)


### Funcionalidades

* adiciona coleta de telefone e proibe escala de voluntario em mesmo dia e horário ([42d3645](https://github.com/DanVi-Solutions/ServusApp/commit/42d3645eba549de14d0d9b002d34845d8e5befcb))

## 1.0.0 (2026-12-08)

Primeira versão estável do **Servus**, a plataforma para organizar escalas, agenda e ministérios da igreja.

### Funcionalidades

#### Acesso e contas

- Entrada sem senha, com código de credencial individual criado pela liderança.
- Recuperação de acesso com códigos de recuperação.
- Funções com permissões próprias: Administrador, Líder Geral, Gerente do Ministério, Responsável das Escalas e Membro Voluntário.
- Exclusão da própria conta a qualquer momento, com remoção automática das escalas e aviso à liderança.

#### Escalas

- Escalas mensais com rascunho e publicação.
- Preenchimento manual, distribuição automática conforme a disponibilidade ou inscrição voluntária em vagas abertas.
- Confirmação de presença e check-in no dia do culto.
- Pedidos de troca com indicação de substituto do mesmo ministério.
- Exportação da escala em imagem para compartilhar.

#### Agenda anual

- Página pública da agenda da igreja, sem necessidade de login.
- Eventos recorrentes e criação automática das escalas dos ministérios envolvidos.
- Indicação de eventos realizados, em breve e acontecendo agora.

#### Disponibilidade

- Rotina semanal por turno (manhã, tarde e noite).
- Escolha do culto de domingo que a pessoa frequenta.
- Registro de ausências e viagens.

#### Músicas

- Repertório de cada culto com busca de faixas, prévia de áudio, tom, BPM e letras.
- Acesso ao repertório a partir da agenda, direto no horário do culto.

#### Demandas

- Tarefas internas por ministério, com prazo, responsável e filtros.

#### Notificações e integrações

- Notificações no aplicativo e no dispositivo, incluindo avisos urgentes.
- Sincronização opcional das escalas com o Google Agenda.

#### Gestão

- Cadastro de ministérios e participantes.
- Relatórios de participação.

#### Aplicativo

- Instalável no celular (PWA).
- Temas claro e escuro, layout responsivo e carregamento com skeleton.

#### Privacidade

- Política de Privacidade e Termos de Uso, de acordo com a LGPD.

### Projeto

- Código-fonte publicado sob a licença PolyForm Noncommercial 1.0.0.
- Guia de contribuição, Código de Conduta, Política de Segurança e Acordo de Licença de Contribuidor (CLA).
- Verificação automática de lint e build em todos os Pull Requests.
- Releases e changelog gerados automaticamente a partir dos commits.
