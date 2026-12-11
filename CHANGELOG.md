# Changelog

## [1.2.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.1.0...v1.2.0) (2026-12-11)


### Funcionalidades

#### Check-in por QR Code

- O check-in no dia do culto agora pode exigir a leitura, pela câmera do celular, do QR Code oficial exibido na igreja ([d774a92](https://github.com/DanVi-Solutions/ServusApp/commit/d774a9206bef1fb487b291bebf66a6ea9ced912c), [148c69d](https://github.com/DanVi-Solutions/ServusApp/commit/148c69d0bd848e0edc4f21871e3f8c6dc75af41f)).
- A exigência de QR Code vem ativada por padrão em cada escala e pode ser ligada ou desligada na criação ou edição da escala ([d774a92](https://github.com/DanVi-Solutions/ServusApp/commit/d774a9206bef1fb487b291bebf66a6ea9ced912c)).
- Computadores ficam bloqueados para leitura do check-in, evitando confirmações remotas ([d774a92](https://github.com/DanVi-Solutions/ServusApp/commit/d774a9206bef1fb487b291bebf66a6ea9ced912c)).
- Nova seção **QR Code de check-in** em **Configurações**, acessível a Líderes Gerais, Administradores e Desenvolvedores, com exportação em dois formatos: **Banner do Servus** (pronto para imprimir) e **Só o QR Code** (para artes próprias) ([d774a92](https://github.com/DanVi-Solutions/ServusApp/commit/d774a9206bef1fb487b291bebf66a6ea9ced912c), [148c69d](https://github.com/DanVi-Solutions/ServusApp/commit/148c69d0bd848e0edc4f21871e3f8c6dc75af41f)).
- Administradores e Desenvolvedores podem redefinir o QR Code oficial a qualquer momento (com confirmação digitada), invalidando imediatamente o cartaz anterior ([d774a92](https://github.com/DanVi-Solutions/ServusApp/commit/d774a9206bef1fb487b291bebf66a6ea9ced912c), [46338f5](https://github.com/DanVi-Solutions/ServusApp/commit/46338f55f76dc8c778e686f4063da817f38ad954)).

#### Dispositivos conectados e login por QR Code

- Cada conta passa a ter limite de até **4 dispositivos conectados** ao mesmo tempo (Administradores e Desenvolvedores não têm limite) ([879e224](https://github.com/DanVi-Solutions/ServusApp/commit/879e224a9d8c96a6f6724c04197c3093d596bb91)).
- Novo login por **QR Code** no computador: basta ler o código na tela de entrada usando o celular principal, conferir o navegador e aprovar sem precisar digitar a credencial ([879e224](https://github.com/DanVi-Solutions/ServusApp/commit/879e224a9d8c96a6f6724c04197c3093d596bb91)).
- Nova tela **Meus dispositivos** no celular para listar aparelhos conectados, ver o último acesso, renomear dispositivos (até 40 caracteres), desconectar aparelhos e gerenciar o **celular principal** ([879e224](https://github.com/DanVi-Solutions/ServusApp/commit/879e224a9d8c96a6f6724c04197c3093d596bb91), [1d0f3ae](https://github.com/DanVi-Solutions/ServusApp/commit/1d0f3aea450b53f2fa44e5f0d9319eb027ac8f10)).
- Ao entrar em um celular novo, o aplicativo oferece durante os primeiros 10 minutos a opção de torná-lo o celular principal; também é possível transferir o posto diretamente em **Meus dispositivos** ([879e224](https://github.com/DanVi-Solutions/ServusApp/commit/879e224a9d8c96a6f6724c04197c3093d596bb91)).

#### Configurações e sessões

- Nova ação **Encerrar todas as sessões** em **Configurações** (restrita a Desenvolvedores, com confirmação digitada), que desconecta todos os usuários de todos os aparelhos mantendo apenas a sessão atual ([46338f5](https://github.com/DanVi-Solutions/ServusApp/commit/46338f55f76dc8c778e686f4063da817f38ad954)).

### Melhorias

- **Nova identidade visual da interface:** paleta clara atualizada, remoção de títulos redundantes, diálogos de confirmação padronizados, botões de salvamento com retorno visual e animações de conclusão, gavetas móveis aprimoradas e visualização expansível da equipe nos cards de escala ([d2b6b18](https://github.com/DanVi-Solutions/ServusApp/commit/d2b6b18f30dff5a02a6b1c91a57730a561b34b4a), [bffbd6c](https://github.com/DanVi-Solutions/ServusApp/commit/bffbd6c80572295fb41a1e969ac77ce221d35654), [46338f5](https://github.com/DanVi-Solutions/ServusApp/commit/46338f55f76dc8c778e686f4063da817f38ad954)).
- **Agenda Anual:** eventos que já aconteceram agora também podem ser excluídos, sem enviar notificações aos escalados de datas passadas ([bffbd6c](https://github.com/DanVi-Solutions/ServusApp/commit/bffbd6c80572295fb41a1e969ac77ce221d35654)).

### Removido

- Removida a integração de sincronização com o **Google Agenda** do aplicativo, da API, do banco de dados e das variáveis de ambiente ([16c1054](https://github.com/DanVi-Solutions/ServusApp/commit/16c1054490eb3f16692434dd75e8450fd64b4ec3)).

### Correções

- Administradores e Desenvolvedores agora podem escalar o Líder Geral tanto na API quanto na interface ([148c69d](https://github.com/DanVi-Solutions/ServusApp/commit/148c69d0bd848e0edc4f21871e3f8c6dc75af41f), [d472528](https://github.com/DanVi-Solutions/ServusApp/commit/d472528b0e548c72c9cbbe9f9e814983f4670178)).
- O modo de manutenção agora tem prioridade na validação das requisições e na renovação de sessão, evitando avisos de sessão encerrada enquanto o sistema estiver em manutenção ([1d0f3ae](https://github.com/DanVi-Solutions/ServusApp/commit/1d0f3aea450b53f2fa44e5f0d9319eb027ac8f10)).
- Ajustes de consistência visual em botões, modais de confirmação, escalas, dispositivos e configurações ([1d0f3ae](https://github.com/DanVi-Solutions/ServusApp/commit/1d0f3aea450b53f2fa44e5f0d9319eb027ac8f10), [46338f5](https://github.com/DanVi-Solutions/ServusApp/commit/46338f55f76dc8c778e686f4063da817f38ad954)).

### Privacidade

- Política de Privacidade e Termos de Uso atualizados com o uso local da câmera no check-in (sem gravação ou envio de imagens), os dados de sessões/dispositivos e login por QR Code, as regras de uso do QR Code oficial e a remoção do Google Agenda ([148c69d](https://github.com/DanVi-Solutions/ServusApp/commit/148c69d0bd848e0edc4f21871e3f8c6dc75af41f), [879e224](https://github.com/DanVi-Solutions/ServusApp/commit/879e224a9d8c96a6f6724c04197c3093d596bb91), [16c1054](https://github.com/DanVi-Solutions/ServusApp/commit/16c1054490eb3f16692434dd75e8450fd64b4ec3), [1d0f3ae](https://github.com/DanVi-Solutions/ServusApp/commit/1d0f3aea450b53f2fa44e5f0d9319eb027ac8f10)).

### Projeto

- Adicionada proteção no GitHub Actions para permitir Pull Requests na `main` apenas a partir da branch `develop` (ou PR automático do `release-please`), com workflows de lint e build corrigidos para `develop` ([baea3e8](https://github.com/DanVi-Solutions/ServusApp/commit/baea3e844031b77b3c330b16cf3f5f7b140cd3dc), [d16b158](https://github.com/DanVi-Solutions/ServusApp/commit/d16b15898fdd1ad171c7b4f8e1d9554108ac6062)).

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
