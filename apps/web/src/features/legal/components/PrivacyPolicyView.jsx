import {
  DATA_CONTROLLERS,
  PRODUCER_NAME,
} from "@/features/legal/legalDocuments";
import {
  ContactEmail,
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
          demandas, repertório de músicas, programação dos cultos, relatórios e
          a agenda anual de eventos. Os dados servem apenas para essa
          organização e são administrados pela liderança da igreja.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="2. Quem é responsável pelos seus dados">
        <LegalParagraph>
          O Servus é um produto do <strong>{PRODUCER_NAME}</strong>, iniciativa
          fundada por <strong>{DATA_CONTROLLERS}</strong>, que são os
          controladores dos dados tratados no Servus e respondem pelo
          aplicativo.
        </LegalParagraph>
        <LegalParagraph>
          A liderança da igreja usa o Servus para organizar os ministérios e tem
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
            <strong>Meu perfil</strong>. Desenvolvedores não informam telefone;
            administradores podem informá-lo de forma opcional em{" "}
            <strong>Meu perfil</strong>. Ele pode ser usado para enviar avisos
            importantes das suas escalas pelo WhatsApp, quando esse recurso
            estiver ativo na igreja e no seu ministério. Você pode silenciar ou
            reativar esses avisos quando quiser em <strong>Meu perfil</strong>.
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
            <strong>Programação dos cultos:</strong> os blocos de cada culto,
            com o nome do responsável e as observações que a equipe escrever, e
            quem recebeu acesso para acompanhar a programação. Durante o
            controle ao vivo, a equipe também vê em tempo real quem está com a
            tela de controle aberta; essa presença não fica gravada.
          </li>
          <li>
            <strong>Relatórios da liderança:</strong> números de participação
            calculados a partir das escalas, como confirmações, presenças,
            faltas e recusas, incluindo os de cada pessoa nas escalas ainda
            guardadas. Servem para a liderança equilibrar as equipes.
          </li>
          <li>
            <strong>Avisos:</strong> as notificações que o Servus envia para
            você dentro do aplicativo e, se você permitir, as notificações no
            seu celular ou computador.
          </li>
          <li>
            <strong>Câmera:</strong> usada apenas para ler QR Codes: o de
            check-in, exibido na igreja, e o de conexão de um novo aparelho, em{" "}
            <strong>Meus dispositivos</strong>. A leitura acontece no próprio
            celular: o Servus recebe só o código lido, não grava fotos nem
            vídeos e não envia imagens para nenhum lugar. A câmera só liga
            depois que você toca em <strong>Avançar</strong> e permite o acesso,
            e é desligada quando a leitura termina ou a tela é fechada. Você
            pode retirar a permissão quando quiser nas configurações do
            navegador, mas sem ela não é possível ler esses códigos.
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
          <li>
            <strong>Registros de segurança:</strong> ações como entradas
            recusadas, troca de código e mudança de função ficam registradas no
            servidor com a data e um identificador interno da conta, sem o seu
            nome, telefone ou código de acesso. Servem para investigar problemas
            de segurança.
          </li>
        </LegalList>
        <LegalParagraph>
          O Servus <strong>não</strong> pede e-mail, CPF, endereço, foto ou a
          sua localização, e não guarda imagens da câmera.
        </LegalParagraph>
        <LegalParagraph>
          Para manter você conectado e lembrar das suas preferências (como o
          tema claro ou escuro), o Servus guarda algumas informações no próprio
          navegador. Não usamos cookies de publicidade nem ferramentas de
          rastreamento ou de análise de comportamento.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="4. Quem pode ver os seus dados">
        <LegalList>
          <li>
            <strong>Dentro da igreja:</strong> os seus dados de escala e
            disponibilidade aparecem para os membros e líderes dos ministérios
            de que você participa, de acordo com a função de cada um. Líderes
            podem exportar escalas, demandas e a agenda para compartilhar com a
            equipe.
          </li>
          <li>
            <strong>Relatórios:</strong> só a liderança vê, e apenas dos
            ministérios de que participa. Administradores veem os de todos.
          </li>
          <li>
            <strong>Responsáveis pelo aplicativo:</strong> têm acesso técnico ao
            sistema e ao banco de dados para manter o Servus funcionando e
            resolver problemas.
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
            <strong>Telas de retorno:</strong> quem tem o link de uma tela vê,
            sem entrar na conta, o nome e o horário do culto, os títulos e o
            tempo dos blocos e os avisos enviados para ela. O responsável e as
            observações de cada bloco não aparecem. Por isso, a equipe não deve
            escrever dados pessoais nos títulos e nos avisos.
          </li>
          <li>
            <strong>Venda de dados:</strong> o Servus não vende nem aluga dados
            pessoais.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="5. Serviços usados para funcionar">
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
            <strong>WhatsApp (Meta):</strong> quando os avisos pelo WhatsApp
            estiverem ativos, o seu telefone, o seu nome e os dados básicos da
            escala (nome, ministério, data e horário) são enviados à{" "}
            <strong>WhatsApp Business Platform (Meta)</strong> apenas para
            entregar o aviso. Nos registros internos de envio e custo, o número
            de telefone não fica salvo em texto aberto.
          </li>
          <li>
            <strong>Músicas e letras:</strong> ao buscar uma música, só o nome
            da música ou do artista é enviado a catálogos públicos de músicas e
            letras. As capas e as prévias de áudio são carregadas direto desses
            catálogos pelo seu navegador, que nesse momento informa a eles dados
            técnicos comuns a qualquer site, como o endereço de IP. O seu nome e
            os seus dados do Servus não são enviados.
          </li>
        </LegalList>
        <LegalParagraph>
          Esses serviços são usados em planos gratuitos. Por isso, o Servus pode
          ficar lento ou fora do ar em alguns momentos. Veja mais nos{" "}
          <InternalLink href="/termos">Termos de Uso</InternalLink>.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="6. Por quanto tempo guardamos">
        <LegalList>
          <li>
            <strong>Escalas:</strong> as escalas de meses anteriores são
            apagadas automaticamente quando um novo mês de escalas começa.
          </li>
          <li>
            <strong>Relatórios:</strong> depois que as escalas são apagadas,
            ficam só os totais do mês de cada ministério, sem nomes, por 12
            meses.
          </li>
          <li>
            <strong>Programação dos cultos:</strong> é apagada automaticamente,
            com o histórico, cerca de 30 minutos depois do horário de término ou
            do encerramento, o que acontecer por último.
          </li>
          <li>
            <strong>Agenda anual:</strong> os eventos de anos anteriores são
            apagados automaticamente.
          </li>
          <li>
            <strong>Notificações:</strong> as lidas são apagadas depois de 15
            dias, e as demais depois de 60 dias. Avisos sobre uma escala são
            apagados um dia depois dela. Registros técnicos de entrega pelo
            WhatsApp são apagados em até 90 dias, ficando apenas os totais
            mensais sem nomes ou telefones por 12 meses.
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

      <LegalSection title="7. Como excluir a sua conta">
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
            Eventos, demandas e músicas que você cadastrou continuam no sistema
            para a equipe, mas deixam de ficar ligados ao seu nome.
          </li>
          <li>
            Administradores não podem excluir a própria conta, para que o
            sistema não fique sem administração. Outro administrador pode fazer
            isso por eles.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="8. Segurança">
        <LegalParagraph>
          O acesso ao Servus é feito por credencial individual, a comunicação
          com o servidor é criptografada e cada pessoa só acessa o que a sua
          função permite. As credenciais são guardadas de forma protegida. O
          código do Servus é público, mas os dados não: eles ficam em um banco
          de dados protegido, acessível apenas pelo próprio serviço e pelos
          responsáveis por mantê-lo. Nenhum sistema é totalmente imune a falhas;
          se acontecer algum incidente que afete os seus dados, os responsáveis
          pelo Servus vão avisar as pessoas afetadas.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="9. Menores de idade">
        <LegalParagraph>
          Voluntários com menos de 18 anos só devem ser cadastrados com o
          conhecimento e a autorização dos pais ou responsáveis. O Servus guarda
          apenas os dados necessários para a organização das escalas.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="10. Seus direitos">
        <LegalParagraph>
          Pela LGPD, você pode saber quais dados seus estão guardados, pedir a
          correção de dados errados, pedir a exclusão e saber com quem eles são
          compartilhados. Boa parte disso pode ser feita no próprio Servus, em{" "}
          <strong>Meu perfil</strong> e <strong>Disponibilidade</strong>. Para o
          restante, escreva para <ContactEmail /> ou fale com a liderança do seu
          ministério.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="11. Mudanças nesta Política">
        <LegalParagraph>
          Esta Política pode ser atualizada quando o Servus mudar. A data da
          última atualização fica sempre no topo desta página.
        </LegalParagraph>
      </LegalSection>
    </LegalPage>
  );
}
