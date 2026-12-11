import { ShieldCheckIcon } from "@/components/ui/icons";
import { DATA_CONTROLLERS } from "@/features/legal/legalDocuments";
import {
  ContactEmail,
  ExternalLink,
  InternalLink,
  LegalList,
  LegalPage,
  LegalParagraph,
  LegalSection,
} from "./LegalPage";

export function PrivacyPolicyView() {
  return (
    <LegalPage
      href="/privacidade"
      eyebrow="TRANSPARÊNCIA E PROTEÇÃO DE DADOS"
      title="Política de Privacidade"
      updatedAt="dezembro de 2026"
      intro={
        <>
          Esta Política explica quais dados o <strong>Servus</strong> guarda,
          para que eles são usados, quem pode vê-los e como você pode pedir a
          correção ou a exclusão deles, de acordo com a Lei Geral de Proteção de
          Dados (LGPD — Lei nº 13.709/2018).
        </>
      }
    >
      <LegalSection title="1. Sobre o Servus">
        <LegalParagraph>
          O Servus é a ferramenta que a igreja usa para organizar os seus
          ministérios: escalas de serviço, disponibilidade dos voluntários,
          demandas, repertório de músicas e a agenda anual de eventos. Os dados
          servem apenas para essa organização e são administrados pela liderança
          da igreja.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="2. Quem é responsável pelos seus dados">
        <LegalParagraph>
          Os controladores dos dados tratados no Servus são{" "}
          <strong>{DATA_CONTROLLERS}</strong>, responsáveis pelo aplicativo. A
          liderança da igreja usa o Servus para organizar os ministérios e tem
          acesso aos dados conforme a função de cada líder.
        </LegalParagraph>
        <LegalParagraph>
          Para dúvidas, pedidos sobre os seus dados ou para relatar um problema
          de segurança, escreva para <ContactEmail />.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="3. Quais dados guardamos e para quê">
        <LegalList>
          <li>
            <strong>Cadastro e acesso:</strong> seu nome, nome de usuário,
            função no sistema, ministérios de que participa e a sua credencial
            de acesso. Eles servem para você entrar no Servus e para cada pessoa
            ver apenas o que a função dela permite.
          </li>
          <li>
            <strong>Telefone:</strong> o seu número de telefone, pedido no
            primeiro acesso e que você pode alterar em{" "}
            <strong>Meu perfil</strong>. Ele será usado em funções da
            plataforma, como os avisos pelo WhatsApp, que ainda não estão
            disponíveis. Quando esses avisos forem lançados, esta Política será
            atualizada para informar o serviço usado no envio.
          </li>
          <li>
            <strong>Disponibilidade e ausências:</strong> os dias e períodos em
            que você pode servir, o culto que costuma frequentar e as datas em
            que vai estar ausente. Servem para montar escalas que respeitem a
            sua rotina. O <strong>motivo</strong> de uma ausência é opcional e
            só você consegue vê-lo; a liderança vê apenas o período.
          </li>
          <li>
            <strong>Escalas e participação:</strong> as escalas em que você foi
            incluído(a), confirmações e recusas, presença registrada no
            check-in, pedidos de substituição, demandas atribuídas a você e
            músicas que você adicionou a um repertório.
          </li>
          <li>
            <strong>Avisos:</strong> as notificações que o Servus envia para
            você dentro do aplicativo e, se você permitir, as notificações no
            seu celular ou computador.
          </li>
          <li>
            <strong>Câmera:</strong> usada apenas no check-in, para ler o QR
            Code exibido na igreja. A leitura acontece no próprio celular: o
            Servus recebe só o código lido, não grava fotos nem vídeos e não
            envia imagens para nenhum lugar. A câmera só liga depois que você
            toca em <strong>Avançar</strong> e permite o acesso, e é desligada
            quando a leitura termina ou a tela é fechada. Você pode retirar a
            permissão quando quiser nas configurações do navegador, mas sem ela
            não é possível fazer o check-in.
          </li>
          <li>
            <strong>Sessões:</strong> o tipo de navegador e dispositivo de cada
            acesso, o nome que você der a cada aparelho e quando ele foi usado
            pela última vez, para manter você conectado com segurança, mostrar
            seus aparelhos em <strong>Meus dispositivos</strong> e identificar o
            seu celular principal (o primeiro celular em que você entrou ou o
            que você escolheu). Ao entrar por QR Code, o Servus guarda por no
            máximo 2 minutos um pedido com o navegador que exibiu o código,
            apagado assim que o login termina.
          </li>
        </LegalList>
        <LegalParagraph>
          O Servus <strong>não</strong> pede CPF, endereço, foto ou a sua
          localização, e não guarda imagens da câmera. O e-mail só é guardado se
          você conectar o Google Agenda (veja o item 4).
        </LegalParagraph>
        <LegalParagraph>
          Para manter você conectado e lembrar das suas preferências (como o
          tema claro ou escuro), o Servus guarda algumas informações no próprio
          navegador. Não usamos cookies de publicidade nem ferramentas de
          rastreamento ou de análise de comportamento.
        </LegalParagraph>
      </LegalSection>

      <LegalSection
        title="4. Integração com o Google Agenda"
        badge={
          <>
            <ShieldCheckIcon />
            Opcional
          </>
        }
      >
        <LegalParagraph>
          Conectar o Google Agenda é opcional. Você pode ativar, pausar ou
          desconectar a qualquer momento em{" "}
          <strong>Meu perfil → Google Agenda</strong>.
        </LegalParagraph>
        <LegalList>
          <li>
            <strong>Permissões pedidas:</strong> ver e editar eventos das suas
            agendas, usada apenas para criar, atualizar e remover os eventos das
            suas escalas; e o seu e-mail do Google, usado apenas para mostrar no
            seu perfil qual conta está conectada.
          </li>
          <li>
            <strong>Quando sincroniza:</strong> o evento é criado na sua agenda
            principal quando você confirma presença ou se inscreve em uma
            escala, e é atualizado ou removido quando a escala muda, é
            cancelada, transferida ou recusada. O Servus não lê, não analisa e
            não apaga os seus outros eventos.
          </li>
          <li>
            <strong>Uso limitado:</strong> o uso e a transferência, pelo Servus,
            de informações recebidas das APIs do Google seguem a{" "}
            <ExternalLink href="https://developers.google.com/terms/api-services-user-data-policy">
              Política de Dados do Usuário dos Serviços de API do Google
            </ExternalLink>
            , incluindo os requisitos de Uso Limitado. Esses dados não são
            vendidos, não são compartilhados com outras pessoas ou empresas, não
            são usados para anúncios e não são usados para treinar modelos de
            inteligência artificial.
          </li>
          <li>
            <strong>Armazenamento e desconexão:</strong> o acesso autorizado
            pelo Google é guardado de forma criptografada enquanto a conexão
            estiver ativa. Ao desconectar, o Servus cancela esse acesso junto ao
            Google e apaga o que estava guardado. Os eventos já criados
            continuam na sua agenda, e você pode apagá-los quando quiser. Também
            é possível cancelar o acesso diretamente em{" "}
            <ExternalLink href="https://myaccount.google.com/permissions">
              myaccount.google.com/permissions
            </ExternalLink>
            .
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="5. Quem pode ver os seus dados">
        <LegalList>
          <li>
            <strong>Dentro da igreja:</strong> os seus dados de escala e
            disponibilidade aparecem para os membros e líderes dos ministérios
            de que você participa, de acordo com a função de cada um. Líderes
            podem exportar escalas e a agenda para compartilhar com a equipe.
          </li>
          <li>
            <strong>Seu telefone:</strong> só você vê o seu número, em{" "}
            <strong>Meu perfil</strong>. Ele não aparece para outros membros nem
            para a liderança.
          </li>
          <li>
            <strong>Agenda anual pública:</strong> a página pública da agenda
            mostra apenas os eventos publicados (nome, data, horários, local e
            descrição), sem nomes de voluntários.
          </li>
          <li>
            <strong>Venda de dados:</strong> o Servus não vende nem aluga dados
            pessoais.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="6. Serviços usados para funcionar">
        <LegalParagraph>
          Para funcionar, o Servus depende de alguns serviços de outras
          empresas, que só recebem o necessário para fazer a sua parte:
        </LegalParagraph>
        <LegalList>
          <li>
            <strong>Hospedagem:</strong> o site fica na <strong>Vercel</strong>,
            o servidor na <strong>Render</strong> e o banco de dados no{" "}
            <strong>Supabase</strong>. Esses serviços podem guardar os dados em
            servidores fora do Brasil, e cada um tem as suas próprias regras de
            segurança e privacidade.
          </li>
          <li>
            <strong>Notificações no dispositivo:</strong> quando ativadas, são
            entregues pelo serviço de notificações do seu navegador ou sistema
            (como Google, Apple ou Mozilla).
          </li>
          <li>
            <strong>Músicas e letras:</strong> ao buscar uma música, só o nome
            da música ou do artista é enviado a catálogos públicos de músicas e
            letras. Nenhum dado seu é enviado junto.
          </li>
        </LegalList>
        <LegalParagraph>
          Esses serviços são usados em planos gratuitos. Por isso, o Servus pode
          ficar lento ou fora do ar em alguns momentos. Veja mais nos{" "}
          <InternalLink href="/termos">Termos de Uso</InternalLink>.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="7. Por quanto tempo guardamos">
        <LegalList>
          <li>
            <strong>Escalas:</strong> as escalas de meses anteriores são
            apagadas automaticamente quando um novo mês de escalas começa.
          </li>
          <li>
            <strong>Agenda anual:</strong> os eventos de anos anteriores são
            apagados automaticamente.
          </li>
          <li>
            <strong>Notificações:</strong> as lidas são apagadas depois de 15
            dias, e as demais depois de 60 dias. Avisos sobre uma escala são
            apagados um dia depois dela.
          </li>
          <li>
            <strong>Demandas concluídas:</strong> são apagadas 15 dias depois de
            concluídas.
          </li>
          <li>
            <strong>Sessões:</strong> cada acesso vale por até 30 dias e é
            apagado quando expira ou quando você sai.
          </li>
          <li>
            <strong>Cadastro, disponibilidade e ausências:</strong> ficam
            guardados enquanto a sua conta existir, inclusive se ela for
            desativada pela liderança.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="8. Como excluir a sua conta">
        <LegalParagraph>
          Você pode excluir a sua conta quando quiser, em{" "}
          <strong>Meu perfil → Excluir conta</strong>. A exclusão é imediata e
          apaga o seu cadastro, ministérios, disponibilidade, ausências,
          notificações e a sua participação em todas as escalas. A liderança do
          seu ministério também pode excluir a sua conta.
        </LegalParagraph>
        <LegalList>
          <li>
            Você sai automaticamente de todas as escalas, inclusive das
            próximas. A liderança dos ministérios recebe um aviso de que essas
            vagas precisam de outra pessoa.
          </li>
          <li>
            Se o Google Agenda estiver conectado, os eventos das suas próximas
            escalas são removidos da sua agenda e o acesso do Servus à sua conta
            Google é cancelado.
          </li>
          <li>
            Eventos, demandas e músicas que você cadastrou continuam no sistema
            para a equipe, mas deixam de ficar ligados ao seu nome.
          </li>
          <li>
            A única exceção é a conta do administrador principal, que não pode
            excluir a si mesma para que o sistema não fique sem administração.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="9. Segurança">
        <LegalParagraph>
          O acesso ao Servus é feito por credencial individual, a comunicação
          com o servidor é criptografada e cada pessoa só acessa o que a sua
          função permite. As credenciais e os acessos ao Google são guardados de
          forma protegida. O código do Servus é público, mas os dados não: eles
          ficam em um banco de dados protegido, acessível apenas pelo próprio
          serviço. Nenhum sistema é totalmente imune a falhas; se acontecer
          algum incidente que afete os seus dados, os responsáveis pelo Servus
          vão avisar as pessoas afetadas.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="10. Menores de idade">
        <LegalParagraph>
          Voluntários com menos de 18 anos só devem ser cadastrados com o
          conhecimento e a autorização dos pais ou responsáveis. O Servus guarda
          apenas os dados necessários para a organização das escalas.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="11. Seus direitos">
        <LegalParagraph>
          Pela LGPD, você pode saber quais dados seus estão guardados, pedir a
          correção de dados errados, pedir a exclusão, saber com quem eles são
          compartilhados e retirar a autorização dada ao Google Agenda. Boa
          parte disso pode ser feita no próprio Servus, em{" "}
          <strong>Meu perfil</strong> e <strong>Disponibilidade</strong>. Para o
          restante, escreva para <ContactEmail /> ou fale com a liderança do seu
          ministério.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="12. Mudanças nesta Política">
        <LegalParagraph>
          Esta Política pode ser atualizada quando o Servus mudar. A data da
          última atualização fica sempre no topo desta página.
        </LegalParagraph>
      </LegalSection>
    </LegalPage>
  );
}
