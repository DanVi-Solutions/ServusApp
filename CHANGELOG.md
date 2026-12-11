# Changelog

## [1.2.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.1.0...v1.2.0) (2026-12-11)


### Funcionalidades

* adiciona limite e controle de dispositivos conectados aos usuários ([879e224](https://github.com/DanVi-Solutions/ServusApp/commit/879e224a9d8c96a6f6724c04197c3093d596bb91))
* adicionando a funcionalidade de confirmar presença por QR Code ([d774a92](https://github.com/DanVi-Solutions/ServusApp/commit/d774a9206bef1fb487b291bebf66a6ea9ced912c))


### Correções

* problemas do front quanto a liberação do admin e dev escalar papeis abaixo deles ([d472528](https://github.com/DanVi-Solutions/ServusApp/commit/d472528b0e548c72c9cbbe9f9e814983f4670178))
* retirando a funcionalidade do google agendas no projeto ([d73f8c9](https://github.com/DanVi-Solutions/ServusApp/commit/d73f8c9c942be01fde028bc253fb892363fdb2a9))
* retirando a funcionalidade do google agendas no projeto ([16c1054](https://github.com/DanVi-Solutions/ServusApp/commit/16c1054490eb3f16692434dd75e8450fd64b4ec3))

## [1.1.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.0.0...v1.1.0) (2026-12-09)


### Funcionalidades

#### Telefone

- O primeiro acesso passa a pedir o número de telefone, que pode ser alterado em Meu perfil.
- Explicação de para que o número é usado: funções da plataforma, como os avisos pelo WhatsApp, que ainda vão chegar.
- O telefone só aparece para a própria pessoa. Administradores e desenvolvedores não informam telefone.

#### Escalas

- Uma pessoa não pode mais estar em duas escalas, de qualquer ministério, que comecem a menos de 1h40 uma da outra.
- A distribuição automática pula quem já está escalado perto do horário.
- Na seleção manual, quem já está escalado no horário aparece por último, bloqueado e com o aviso "Já foi escalado no horário".
- Ao mudar o horário de uma escala, quem passa a ficar em conflito com outra escala sai dela e é avisado.
- A escolha do substituto usa os mesmos cards da escalação, com a disponibilidade de cada pessoa.

#### Notificações

- Novo aviso "Check-in liberado" quando o check-in abre, 10 minutos antes do início da escala.
- "Presença não confirmada" e "Escala precisa de outra pessoa" passam a avisar também o Responsável das Escalas do ministério.

### Correções

- Ligar ou desligar a antecedência de 1 hora na Agenda Anual agora avisa os escalados do novo horário e pede a confirmação de presença de novo.
- A lista de substitutos não mostra mais pessoas que ainda não fizeram o primeiro acesso, que não podiam ser indicadas.
- Textos das notificações sem marcação de gênero.

### Privacidade

- Política de Privacidade e Termos de Uso atualizados com a coleta do telefone.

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
