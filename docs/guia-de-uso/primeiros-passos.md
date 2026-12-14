# Primeiros passos

O **Servus** foi desenhado para que qualquer voluntário consiga começar a usar em poucos segundos, sem precisar criar e-mail de cadastro nem memorizar senhas.

<div class="svs-video-card svs-video-card--single">
  <div class="svs-video-player">
    <video controls preload="metadata" playsinline poster="../../assets/images/preview-schedules.png">
      <source src="../../assets/videos/Servus%20-%20Tutorial%20do%20app.mp4" type="video/mp4">
      Seu navegador não suporta a reprodução de vídeo HTML5.
    </video>
  </div>
  <div class="svs-video-body">
    <div class="svs-video-meta">
      <span class="svs-video-tag">Tutorial em vídeo · 1º acesso e uso diário</span>
    </div>
    <h3>Conheça o aplicativo Servus</h3>
    <p>
      Veja na prática como entrar com sua credencial, acompanhar escalas, confirmar presença, pedir trocas e configurar sua disponibilidade.
    </p>
  </div>
</div>

---

## Como funciona a entrada sem senha

Em vez de e-mail e senha, cada pessoa cadastrada na igreja recebe um **código de credencial** exclusivo no formato `SVS-XXXXXXXXXX` (gerado com letras e números sem caracteres ambíguos como `0`, `O`, `1`, `I` ou `L`).

![Tela de login do Servus com código de credencial e QR Code](../assets/images/preview-login.png)

### Ciclo de vida de uma credencial

| Status | O que significa |
| :----- | :-------------- |
| **Primeiro acesso (`PENDING`)** | A liderança cadastrou o participante e gerou um código temporário para o primeiro login. |
| **Ativo (`ACTIVE`)** | O participante já concluiu o primeiro acesso, definiu seu apelido (`@username`) e guarda seu código definitivo. |
| **Recuperação (`RECOVERING`)** | A liderança emitiu um código temporário de recuperação para quem perdeu o código anterior. |
| **Inativo (`INACTIVE`)** | Acesso suspenso pela liderança; não é possível entrar até a reativação. |

---

## Primeiro acesso passo a passo

1. **Receba o convite da liderança:** o gerente do seu ministério (ou administrador) cadastra seu nome e entrega seu código temporário de primeiro acesso.
2. **Acesse o endereço do Servus** no navegador do celular ou computador e informe o código recebido *(em computadores, para logins futuros após ativar a conta, também é possível entrar lendo um QR Code com o celular principal)*.
3. **Complete seus dados iniciais:**
   - Confira ou ajuste seu **nome e sobrenome**;
   - Escolha um **apelido (`@username`)** único (de 3 a 15 caracteres: letras minúsculas, números, `_` ou `.`);
   - Informe seu **número de telefone** (editável depois em **Meu perfil**; Administradores e Desenvolvedores não precisam informar telefone);
   - Informe sua disponibilidade inicial e o culto de domingo que costuma frequentar (você pode alterar depois).
4. **Guarde seu código definitivo:** ao concluir o primeiro acesso, o Servus emite seu **código definitivo pessoal**. Salve-o em um lugar seguro (como um gerenciador de senhas ou nota protegida).

!!! info "Privacidade e uso do telefone"
    O número de telefone é usado apenas para funções da plataforma — como os futuros avisos pelo WhatsApp — e **fica visível exclusivamente para você** (ninguém mais na igreja vê seu número no aplicativo).

!!! warning "Atenção ao código definitivo"
    O código definitivo substitui o código temporário de primeiro acesso. Após a ativação, apenas você visualiza esse código — a liderança não tem acesso a ele.

---

## Perdi meu código: como recuperar o acesso

1. Peça ao **Gerente do Ministério**, **Líder Geral** ou **Administrador** para gerar um novo código de acesso na tela **Participantes**.
2. Sua conta entra em estado de **Recuperação** e a liderança entrega o código temporário gerado.
3. Entre no Servus com esse código temporário, conclua a recuperação e salve o novo código definitivo gerado para você.

!!! tip "Sessões, limite de aparelhos e login por QR Code"
    Sua sessão permanece conectada por até **30 dias** no dispositivo (com renovação automática) e cada conta comum pode ficar conectada em até **4 dispositivos** ao mesmo tempo. No **celular principal**, toque na sua foto e acesse **Meus dispositivos** para renomear ou desconectar aparelhos e conectar computadores por **QR Code** ([ver guia de dispositivos e acesso](dispositivos-e-acesso.md)).

---

## Como instalar o Servus no celular (PWA)

O Servus é um **Progressive Web App (PWA)**: não precisa passar por loja de aplicativos, ocupa quase zero espaço e oferece notificações nativas no aparelho.

=== "Android (Chrome / Edge)"

    1. Abra o Servus no navegador Chrome ou Edge.
    2. Toque no banner **Instalar aplicativo** exibido na tela — ou abra o menu (`⋮`) no canto superior direito.
    3. Toque em **Adicionar à tela inicial** / **Instalar aplicativo** e confirme.

=== "iPhone / iPad (Safari)"

    1. Abra o Servus no **Safari** (outros navegadores no iOS não suportam instalação PWA com notificações).
    2. Toque no botão **Compartilhar** (quadrado com seta para cima) na barra inferior.
    3. Role e toque em **Adicionar à Tela de Início**.
    4. Confirme tocando em **Adicionar**.

    !!! info "Notificações no iOS"
        No iPhone/iPad (iOS 16.4+), as notificações push só ficam disponíveis quando você abre o Servus **pelo ícone instalado na Tela de Início**.

=== "Computador (Chrome / Edge)"

    1. Acesse o Servus no Chrome ou Edge.
    2. Clique no ícone de instalação na barra de endereços (canto direito).
    3. Clique em **Instalar** para abrir o Servus como aplicativo independente.

---

## Primeiras configurações recomendadas

Assim que entrar pela primeira vez, vale revisar três ajustes rápidos:

1. **Tema claro ou escuro:** alterne no menu lateral conforme sua preferência.
2. **Minha disponibilidade:** marque os turnos em que você pode servir e escolha o culto de domingo que frequenta ([ver guia de disponibilidade](disponibilidade-e-ausencias.md)).
3. **Notificações no dispositivo:** ative o Web Push no **Perfil** para receber avisos de novas escalas, lembretes de 24h e pedidos de troca ([ver guia de notificações](notificacoes-e-integracoes.md)).
