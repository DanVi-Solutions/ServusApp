import {
  DATA_CONTROLLERS,
  PRODUCER_NAME,
  SOURCE_CODE_LICENSE_URL,
  SOURCE_CODE_URL,
} from "@/features/legal/legalDocuments";
import {
  ContactEmail,
  ExternalLink,
  InternalLink,
  LegalList,
  LegalPage,
  LegalParagraph,
  LegalSection,
} from "./LegalPage";

export function TermsOfUseView() {
  return (
    <LegalPage
      href="/termos"
      title="Termos de Uso"
      updatedAt="dezembro de 2026"
      intro={
        <>
          Estes Termos explicam como o <strong>Servus</strong> deve ser usado,
          quais são as responsabilidades de cada pessoa e o que esperar do
          funcionamento do serviço. Ao acessar o Servus, você concorda com eles.
        </>
      }
    >
      <LegalSection title="1. O que é o Servus">
        <LegalParagraph>
          O Servus é uma ferramenta gratuita, sem fins lucrativos, usada pela
          igreja para organizar os seus ministérios: escalas de serviço,
          disponibilidade dos voluntários, substituições, demandas, repertório
          de músicas, programação dos cultos, telas de retorno, relatórios e a
          agenda anual de eventos. O uso é restrito aos membros cadastrados pela
          liderança.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="2. Acesso e credencial">
        <LegalList>
          <li>
            A sua credencial de acesso é criada pela liderança, é{" "}
            <strong>pessoal e intransferível</strong> e não deve ser
            compartilhada com ninguém.
          </li>
          <li>
            Tudo o que for feito com a sua credencial é considerado feito por
            você. Se perder a credencial ou suspeitar que outra pessoa a está
            usando, avise a liderança para que ela seja substituída.
          </li>
          <li>
            Informe um número de telefone seu e mantenha-o atualizado em{" "}
            <strong>Meu perfil</strong>. Desenvolvedores não informam telefone;
            administradores podem informá-lo de forma opcional em{" "}
            <strong>Meu perfil</strong>.
          </li>
          <li>
            Você pode ficar conectado em até 4 dispositivos ao mesmo tempo
            (administradores não têm esse limite). O primeiro celular em que
            você entrar é o seu celular principal: só nele você conecta e
            desconecta aparelhos em <strong>Meus dispositivos</strong>. Para
            entrar em um quinto, desconecte um deles por lá. Você pode passar o
            posto para outro celular, pelo celular principal ou ao entrar em um
            celular novo; computadores nunca são o dispositivo principal.
            Administradores não têm celular principal: qualquer celular em que
            estejam conectados gerencia os aparelhos.
          </li>
          <li>
            Ao entrar por QR Code, só aprove no celular principal a conexão de
            um aparelho que você mesmo abriu. Quem for aprovado passa a usar a
            sua conta.
          </li>
          <li>
            Em aparelhos compartilhados, saia da sua conta ao terminar de usar.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="3. Funções e permissões">
        <LegalParagraph>
          Cada pessoa tem uma função — Membro Voluntário, Responsável das
          Escalas, Gerente do Ministério, Líder Geral ou Administrador — e só vê
          e altera o que essa função permite. As funções são definidas pela
          liderança, e ninguém pode alterar a própria função. Os responsáveis
          pelo aplicativo têm um acesso técnico, usado só para manter o Servus
          funcionando.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="4. Compromissos de quem serve">
        <LegalList>
          <li>
            Manter a sua disponibilidade e as suas ausências atualizadas, para
            que as escalas sejam montadas de acordo com a sua rotina.
          </li>
          <li>
            Confirmar ou recusar as escalas com antecedência e, se não puder
            comparecer, pedir substituição pelo próprio Servus o quanto antes.
          </li>
          <li>
            Fazer o check-in ao chegar para servir, dentro do horário permitido,
            lendo com a câmera do celular o QR Code exibido na igreja.
          </li>
          <li>
            Tratar com respeito e discrição as informações de outros membros que
            você vê no Servus.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="5. Compromissos da liderança">
        <LegalList>
          <li>
            Usar os dados dos voluntários apenas para organizar os ministérios.
          </li>
          <li>
            Compartilhar escalas, demandas e agendas exportadas somente com quem
            precisa delas para servir.
          </li>
          <li>
            Conferir a distribuição automática antes de confirmar. Ela é uma
            sugestão: a decisão sobre quem serve é da liderança.
          </li>
          <li>
            Usar os relatórios para cuidar da equipe, sem expor a participação
            de ninguém.
          </li>
          <li>
            Compartilhar o link das telas de retorno só com quem cuida delas e
            não escrever dados pessoais nos títulos e avisos, porque quem tem o
            link vê a tela sem entrar na conta.
          </li>
          <li>
            Manter os cadastros atualizados e desativar o acesso de quem deixar
            o ministério.
          </li>
          <li>
            Exibir o QR Code de check-in apenas dentro da igreja e redefini-lo
            se ele for divulgado fora dela.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="6. O que não é permitido">
        <LegalList>
          <li>
            Compartilhar a sua credencial ou usar a credencial de outra pessoa.
          </li>
          <li>
            Fazer check-in sem estar na igreja, por exemplo usando uma foto do
            QR Code, ou repassar o QR Code para outras pessoas.
          </li>
          <li>
            Tentar acessar informações ou funções que a sua função não permite,
            ou tentar burlar as regras do sistema.
          </li>
          <li>
            Usar os dados de outros membros para fins que não sejam a
            organização dos ministérios, como propaganda, vendas ou campanhas.
          </li>
          <li>
            Escrever conteúdo ofensivo, discriminatório ou ilegal em nomes de
            eventos, descrições, demandas ou qualquer outro campo.
          </li>
          <li>
            Fazer qualquer ação que prejudique o funcionamento do Servus, como
            acessos automatizados em excesso.
          </li>
          <li>
            Explorar falhas de segurança. Se encontrar uma, avise por{" "}
            <ContactEmail /> sem divulgá-la publicamente.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="7. Músicas e letras">
        <LegalParagraph>
          As informações de músicas, as letras e as prévias de áudio vêm de
          catálogos públicos externos e pertencem aos seus autores e detentores
          de direitos. Elas estão no Servus apenas para ajudar na preparação do
          ministério. Confira letras, tons e demais detalhes antes de usar, pois
          o Servus não garante que estejam sempre corretos.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="8. Autoria e código-fonte">
        <LegalParagraph>
          O Servus, incluindo o nome, o logotipo, o visual e o código, foi
          criado por <strong>{DATA_CONTROLLERS}</strong>, fundadores do{" "}
          <strong>{PRODUCER_NAME}</strong>, que produz o aplicativo.
        </LegalParagraph>
        <LegalList>
          <li>
            O <ExternalLink href={SOURCE_CODE_URL}>código-fonte</ExternalLink> é
            público e pode ser usado para fins não comerciais nos termos da{" "}
            <ExternalLink href={SOURCE_CODE_LICENSE_URL}>
              licença PolyForm Noncommercial 1.0.0
            </ExternalLink>
            . Essa licença trata do código; o uso deste serviço segue estes
            Termos.
          </li>
          <li>
            A licença não autoriza o uso do nome e do logotipo do Servus em
            outras versões do aplicativo.
          </li>
          <li>
            O que você e a liderança cadastram no Servus, como eventos, escalas
            e demandas, continua sendo de vocês e é usado apenas para o
            funcionamento do serviço.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="9. Disponibilidade do serviço">
        <LegalParagraph>
          O Servus funciona em serviços de hospedagem em planos gratuitos
          (Vercel, Render e Supabase). Por isso,{" "}
          <strong>não há garantia</strong> de que ele vai estar disponível o
          tempo todo:
        </LegalParagraph>
        <LegalList>
          <li>
            O primeiro acesso depois de um tempo sem uso pode demorar alguns
            segundos para carregar.
          </li>
          <li>
            O serviço pode ficar fora do ar, lento ou com funções indisponíveis
            por limites dos planos gratuitos, falhas dos provedores ou
            manutenções.
          </li>
          <li>
            Notificações podem atrasar ou não chegar, dependendo do aparelho, do
            navegador e da conexão.
          </li>
        </LegalList>
        <LegalParagraph>
          Por isso, não dependa só do Servus para compromissos importantes: em
          caso de dúvida ou instabilidade, confirme as informações diretamente
          com a liderança do seu ministério.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="10. Limitação de responsabilidade">
        <LegalParagraph>
          O Servus é oferecido como está, gratuitamente. A equipe responsável
          faz o possível para mantê-lo funcionando e para proteger os dados, mas
          não se responsabiliza por faltas, atrasos ou desencontros causados por
          instabilidade do serviço, notificações não entregues, informações
          desatualizadas ou perda de dados por falhas fora do seu controle.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="11. Desativação e exclusão da conta">
        <LegalParagraph>
          A liderança pode desativar o acesso de quem deixar o ministério ou
          descumprir estes Termos. Você pode excluir a sua conta a qualquer
          momento em <strong>Meu perfil</strong>: a exclusão é imediata e tira
          você de todas as escalas. Administradores precisam pedir a outro
          administrador. Os detalhes estão na{" "}
          <InternalLink href="/privacidade">
            Política de Privacidade
          </InternalLink>
          .
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="12. Mudanças nestes Termos">
        <LegalParagraph>
          Estes Termos podem ser atualizados quando o Servus mudar. A data da
          última atualização fica sempre no topo desta página, e continuar
          usando o Servus depois de uma mudança significa concordar com a nova
          versão.
        </LegalParagraph>
      </LegalSection>

      <LegalSection title="13. Lei aplicável e contato">
        <LegalParagraph>
          Estes Termos seguem as leis brasileiras. O Servus é mantido pelo{" "}
          <strong>{PRODUCER_NAME}</strong>, iniciativa de{" "}
          <strong>{DATA_CONTROLLERS}</strong>. Dúvidas, pedidos ou problemas
          podem ser enviados para <ContactEmail />.
        </LegalParagraph>
      </LegalSection>
    </LegalPage>
  );
}
