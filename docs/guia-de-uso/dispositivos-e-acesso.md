# Dispositivos e acesso por QR Code

O Servus organiza seus aparelhos conectados para proteger sua credencial, facilitar a entrada no computador sem precisar digitar o código e evitar sessões esquecidas em dispositivos que você não usa mais.

---

## Limite de dispositivos conectados

Cada conta comum pode permanecer conectada em até **4 dispositivos ao mesmo tempo** (celulares, tablets ou computadores), com validade de **30 dias** por sessão e renovação automática durante o uso.

- Se você tentar entrar em um **5º dispositivo**, o login será bloqueado (`DEVICE_LIMIT`) até que você desconecte um dos aparelhos antigos.
- **Exceção:** contas com papel de **Administrador** ou **Desenvolvedor** não têm limite de dispositivos conectados.

---

## O que é o Celular Principal

Para manter a segurança da conta, a gestão dos aparelhos conectados é centralizada em um único **celular principal**:

- **Apenas celulares podem ser o principal:** computadores e notebooks nunca gerenciam dispositivos.
- **Escolha automática inicial:** enquanto você não escolher outro aparelho, o celular principal é o **primeiro celular** em que você entrou (a sessão móvel ativa mais antiga).
- **O que só o celular principal faz:**
  - abrir a tela **Meus dispositivos** e ver todos os aparelhos conectados;
  - aprovar login por **QR Code** no computador;
  - **renomear** qualquer dispositivo conectado;
  - **desconectar** outros dispositivos remotamente;
  - **transferir** o posto de celular principal para outro celular conectado.
- **Saída do celular principal:** se você fizer logout no celular principal (ou se ele for desconectado), o próximo celular conectado há mais tempo assume o posto automaticamente.

!!! info "Regra especial para Administradores e Desenvolvedores"
    Contas com papel `ADMINISTRATOR` ou `DEVELOPER` **não possuem conceito de celular principal**: **qualquer celular** conectado nessas contas pode abrir **Meus dispositivos**, desconectar aparelhos, renomear dispositivos e aprovar login por QR Code. O acesso via computador continua restrito (não gerencia dispositivos).

---

## Como definir ou trocar o celular principal

### 1. Ao entrar em um celular novo

Sempre que você fizer login em um **novo celular** (diferente do celular principal atual), durante os **primeiros 10 minutos** da sessão o Servus exibe automaticamente o aviso **"Novo celular identificado"**:

- Toque em **Tornar principal** para transferir o gerenciamento para o novo celular na hora.
- Se escolher **Agora não**, o celular anterior continua como principal. Passado o prazo de 10 minutos, a transferência só pode ser feita pelo celular principal atual (ou saindo e entrando novamente no novo celular).

### 2. Pelo celular principal atual

1. No celular principal, toque na sua foto e abra **Meus dispositivos**.
2. Toque no outro celular conectado na lista.
3. Escolha **Tornar principal** e confirme.

### 3. Se você perdeu o celular antigo ou trocou de aparelho

- **Ainda lembra seu código de credencial:** entre no Servus pelo novo celular (se ele já estava conectado antes, toque em **Sair** e entre de novo) para receber o aviso nos **10 primeiros minutos** e assumir o posto de principal.
- **Atingiu o limite de 4 dispositivos:** peça ao **Gerente do Ministério**, **Líder Geral** ou **Administrador** para desconectar as sessões da sua conta em **Participantes** e entre novamente pelo novo celular.

---

## Tela Meus dispositivos

No celular, toque na sua foto no canto superior e selecione **Meus dispositivos** (`/devices`):

- **Atalho exclusivo no celular:** em computadores o item não aparece no menu (e o acesso direto exibe uma tela orientando a usar o celular principal).
- **Resumo de conexões:** mostra quantos dos **4** dispositivos permitidos estão em uso (ou o total de conectados, para Administradores/Desenvolvedores).
- **Lista de aparelhos:** exibe o dispositivo atual em destaque, a data de conexão e quando cada aparelho teve seu **último acesso**.
- **Renomear dispositivo:** toque no aparelho e depois no ícone de edição para dar um nome amigável (até **40 caracteres**, como *"Celular da Ana"* ou *"Notebook da igreja"*). Deixar o campo em branco restaura o nome automático detectado pelo navegador e sistema operacional.
- **Desconectar dispositivo:** encerra a sessão daquele aparelho **imediatamente** — qualquer token ativo para de funcionar na hora e o aparelho exigirá novo login. *(Para sair do próprio celular em uso, utilize **Sair** no menu da sua foto.)*

---

## Entrar no computador com QR Code

Em computadores e notebooks, você não precisa digitar seu código de credencial — basta usar seu celular principal para liberar o acesso com segurança:

![Opção Entrar com QR Code na tela de login do Servus](../assets/images/preview-login.png)

```mermaid
sequenceDiagram
    actor U as Pessoa no computador
    participant WEB as Tela de Login (Desktop)
    participant API as Servus API
    actor CEL as Celular Principal

    U->>WEB: Clica em "Entrar com QR Code"
    WEB->>API: POST /auth/qr-login
    API-->>WEB: Exibe QR Code (válido por 2 min)
    loop A cada 2 segundos
        WEB->>API: POST /auth/qr-login/status
    end
    U->>CEL: Abre Meus dispositivos → Ler QR Code
    CEL->>API: POST /auth/qr-login/preview
    API-->>CEL: Mostra navegador/sistema que pediu acesso
    U->>CEL: Confirma tocando em "Conectar"
    CEL->>API: POST /auth/qr-login/approve
    API-->>WEB: Próximo status retorna APPROVED + sessão
    WEB-->>U: Entra automaticamente na conta
```

### Passo a passo

1. No **computador**, abra a tela de login do Servus e clique em **Entrar com QR Code** (o botão aparece apenas em desktops).
2. Um QR Code será exibido na tela com validade de **2 minutos** e **uso único** (se expirar, clique em **Gerar outro**).
3. No **celular principal**, toque na sua foto, abra **Meus dispositivos** e toque em **Ler QR Code** / **Conectar dispositivo**.
4. Autorize o acesso à câmera (se solicitado) e aponte para o QR Code na tela do computador.
5. O celular exibirá qual navegador e sistema operacional solicitaram a entrada. Confira se foi você mesmo e toque em **Conectar**.
6. Em instantes, a tela do computador entrará automaticamente na sua conta.

!!! info "Privacidade da câmera e do login por QR Code"
    - A leitura do QR Code acontece **exclusivamente no navegador do seu celular**: o Servus recebe apenas o código lido e **não grava nem envia imagens ou vídeos**.
    - O pedido de login por QR Code armazena apenas o navegador solicitante por no máximo **2 minutos**, sendo apagado assim que o login é concluído ou expira.
