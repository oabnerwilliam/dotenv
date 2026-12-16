import { env } from '../../lib/env';
import { ContactEmail, List, PublicPage, Section } from './PublicPage';

// O texto promete o que o app faz. Ao mudar o que é coletado, guardado ou enviado a terceiros,
// mudar aqui também (com a data) e conferir docs/operacao/excluir-dados.md.
export function PrivacyPage() {
  return (
    <PublicPage title="Política de privacidade">
      <p>Última atualização: 16 de dezembro de 2026.</p>
      <p>
        Esta política diz quais dados o dotenv trata e o que faz com eles. O responsável é{' '}
        {env.VITE_CONTATO_NOME}, contato <ContactEmail />.
      </p>
      <Section title="Dados da sua conta do Google">
        <p>
          Ao entrar com o Google, o dotenv recebe seu nome, seu e-mail e o endereço da sua foto de
          perfil. Ele não pede acesso ao Gmail, ao Drive, à agenda nem a outros dados da sua conta.
        </p>
      </Section>
      <Section title="Dados criados pelo uso">
        <List>
          <li>A equipe de que você participa, seu papel, convites e pedidos de entrada.</li>
          <li>
            Projetos, ambientes, serviços, reservas, bloqueios, anotações e o histórico dessas ações.
          </li>
          <li>
            Nomes de pessoas responsáveis (Dev e QA) e dados de tarefas e deploys, digitados pela
            equipe ou lidos das plataformas que ela conectar.
          </li>
          <li>Registros do serviço de login, como o endereço IP e o navegador usados para entrar.</li>
        </List>
      </Section>
      <Section title="Para que usamos">
        <p>
          Para você entrar no app, saber quem faz parte da equipe e mostrar quem está usando cada
          ambiente. Os dados do Google não são usados para nenhuma outra finalidade.
        </p>
      </Section>
      <Section title="Quem vê">
        <p>
          Os membros da sua equipe veem seu nome, e-mail, foto e o que você fez nos ambientes. Se a
          equipe for marcada como visível, o nome dela aparece na busca para outras pessoas logadas.
        </p>
        <p>
          Os administradores de uma equipe em que você pede para entrar veem seu nome, e-mail e foto,
          e quem você convida vê seu nome e e-mail.
        </p>
      </Section>
      <Section title="Com quem compartilhamos">
        <p>
          Não vendemos dados, não exibimos publicidade e não usamos seus dados para treinar modelos
          de inteligência artificial. Os dados só passam por quem é necessário para o app funcionar:
          o Google (login), o provedor do servidor, o provedor que armazena as cópias de segurança e
          as plataformas que a sua equipe conectar, que recebem as consultas feitas pelo app, como
          números de tarefas e textos de busca. Também podem ser entregues quando a lei exigir.
        </p>
      </Section>
      <Section title="Plataformas conectadas">
        <p>
          Quando uma equipe conecta a sua plataforma de código ou de tarefas, o dotenv guarda a chave
          de acesso cifrada e a usa apenas para ler repositórios, deploys, pull requests e tarefas.
        </p>
      </Section>
      <Section title="No seu navegador">
        <p>
          O dotenv guarda a sua sessão e preferências de tela no armazenamento do navegador. Não usa
          cookies de publicidade nem ferramentas de medição de audiência.
        </p>
      </Section>
      <Section title="Proteção">
        <p>
          O acesso é por HTTPS, cada equipe só enxerga os próprios dados, as chaves de integração são
          cifradas e as cópias de segurança são cifradas antes de sair do servidor.
        </p>
      </Section>
      <Section title="Por quanto tempo">
        <p>
          Os dados da sua conta ficam guardados até você pedir a exclusão, mesmo que você saia da
          equipe. As cópias de segurança são apagadas em até 9 semanas.
        </p>
      </Section>
      <Section title="Seus direitos">
        <p>
          Pela Lei Geral de Proteção de Dados (Lei 13.709/2018), você pode pedir acesso, correção ou
          exclusão dos seus dados escrevendo para <ContactEmail />. Respondemos em até 15 dias. Na
          exclusão, seu nome, e-mail e foto são apagados; o histórico da equipe continua, sem
          identificar você.
        </p>
      </Section>
      <Section title="Mudanças">
        <p>
          Se esta política mudar, a nova versão aparece nesta página com a data. Mudanças no uso dos
          dados do Google serão avisadas no app.
        </p>
      </Section>
    </PublicPage>
  );
}
