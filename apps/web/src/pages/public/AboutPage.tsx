import { env } from '../../lib/env';
import { ContactEmail, List, PublicPage, Section } from './PublicPage';

export function AboutPage() {
  return (
    <PublicPage title="dotenv">
      <p>
        O dotenv é um painel para equipes de desenvolvimento acompanharem e reservarem seus ambientes
        de homologação. Ele mostra quem está usando cada ambiente, para qual tarefa e com quais
        versões dos serviços.
      </p>
      <Section title="O que dá para fazer">
        <List>
          <li>Ver num só lugar o estado de cada ambiente.</li>
          <li>Reservar um ambiente ou bloqueá-lo, dizendo o motivo.</li>
          <li>Consultar o histórico do que aconteceu.</li>
          <li>
            Conectar as plataformas de código e de tarefas da equipe para preencher informações de
            deploys e tarefas.
          </li>
        </List>
      </Section>
      <Section title="Acesso">
        <p>A entrada é pela conta do Google. O dotenv usa apenas o nome, o e-mail e a foto da conta.</p>
      </Section>
      <Section title="Contato">
        <p>
          {env.VITE_CONTATO_NOME} — <ContactEmail />
        </p>
      </Section>
    </PublicPage>
  );
}
