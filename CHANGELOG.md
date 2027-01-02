# Changelog

## [1.4.0](https://github.com/DunoTech/ServusApp/compare/v1.3.0...v1.4.0) (2027-01-02)


### Funcionalidades

* adiciona telas de retorno no servus ([26ba0aa](https://github.com/DunoTech/ServusApp/commit/26ba0aa33d460a0c8d61981e95fdd80ad626b625))
* adicionando a possibilidade de copiar de outras programações e correções de bugs ([f4ccb45](https://github.com/DunoTech/ServusApp/commit/f4ccb45402d45f0f0cdff151830cffaf2af4ecab))
* adicionando os operadores do modo de controle ([3fae7f6](https://github.com/DunoTech/ServusApp/commit/3fae7f60f1f748594977b91ef1a37497e5bb3a58))
* exibe janela personalizada para usuarios autorizados a espectarem ([0595265](https://github.com/DunoTech/ServusApp/commit/059526574a14fc5607236ff33ae10efbc2f31439))
* **whatsapp:** adiciona avisos pelo WhatsApp, controle por ministério e limite de gastos ([f4af6b8](https://github.com/DunoTech/ServusApp/commit/f4af6b8467c9072c009638a4473635e2b60fb91c))


### Correções

* adiciona lint, adiciona arquivos md para IAs e adiciona barra de scroll do servus ([0a4700b](https://github.com/DunoTech/ServusApp/commit/0a4700b5222e9a42b250c64dab1fd699b36db5a2))
* ajusta escala manual, conflitos de agenda, relatórios e urgências ([144ee75](https://github.com/DunoTech/ServusApp/commit/144ee754bce38b3f2f7be86369507c0cf9ffbba9))
* Ajuste de Lint ([dc9dc9d](https://github.com/DunoTech/ServusApp/commit/dc9dc9d6f90de18b48da84f33778f6cb30050055))
* ajustes gerais na aba de programação ([95c0ab6](https://github.com/DunoTech/ServusApp/commit/95c0ab6ea640b61f4368a47a05b54934f90db32a))
* ajustes na tela de controle ([59976df](https://github.com/DunoTech/ServusApp/commit/59976df13663e5ef989c5dd36c67030937a60cdd))
* correção de bugs da tela de programação e melhoria na tela de retorno ([88d166b](https://github.com/DunoTech/ServusApp/commit/88d166bae79ef4e412c49bdcd4a6b636fe41d88e))
* corrige erros de layout e adiciona botão de auto avançar ([ac4de40](https://github.com/DunoTech/ServusApp/commit/ac4de4056ef11b5d2194b452bb19631de79bbf10))
* corrige layout no iPhone e o ±1 min, e adiciona Auto Avanço e novas notificações ([568d056](https://github.com/DunoTech/ServusApp/commit/568d0568a536bdaa6eae7978ea998378e971cb25))
* corrige layout, altera modo de distribuição e publicação em lote ([08f73af](https://github.com/DunoTech/ServusApp/commit/08f73af33a7738ab705c9418f29fb2dfcdbcb2e9))
* corrige problemas ([1d48c97](https://github.com/DunoTech/ServusApp/commit/1d48c9760baa9b3d60c8f6401057dc94d7a37d76))
* corrige versao do whatsapp e design de telas ([a87fc5e](https://github.com/DunoTech/ServusApp/commit/a87fc5e573a0b53d76b50568caad3abc32028b0e))
* **web:** corrige altura do login no PWA e alinha Voltar nas páginas legais ([fc20db5](https://github.com/DunoTech/ServusApp/commit/fc20db5620df7a7bec5807f1b1984a68ff38bb15))
* **whatsapp:** define prioridade de envio do whatsapp para as lideranças ([d0566de](https://github.com/DunoTech/ServusApp/commit/d0566de2fdcde89874d716298ecbe9ab2b429e2c))

## [1.3.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.2.0...v1.3.0) (2026-12-14)


### Funcionalidades

#### Relatórios da liderança

- Os relatórios deixam de usar dados de exemplo e passam a mostrar métricas reais de cada ministério: cobertura das escalas, confirmação, check-in, recusas, trocas pendentes, faltas e saúde da equipe por participante.
- Disponíveis para Responsável das Escalas, Gerente do Ministério, Líder Geral e Administração.
- Os números de cada mês ficam guardados por ministério durante **12 meses**, e os meses mais antigos são apagados automaticamente.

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
- Corrigido o layout da exportação da agenda em imagem.

### Projeto

- README atualizado com as telas da v1.2.0 e um carrossel animado no topo.
- Traduções em inglês do README, do Guia de contribuição, do Código de Conduta, da Política de Segurança e do CLA.

## [1.2.0](https://github.com/DanVi-Solutions/ServusApp/compare/v1.1.0...v1.2.0) (2026-12-11)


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
