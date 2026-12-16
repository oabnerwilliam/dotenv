import { env } from '../../lib/env';
import { ContactEmail, PublicPage, Section } from './PublicPage';

export function TermsPage() {
  return (
    <PublicPage title="Termos de serviço">
      <p>Última atualização: 16 de dezembro de 2026.</p>
      <p>Ao entrar no dotenv, você concorda com estes termos.</p>
      <Section title="O serviço">
        <p>
          O dotenv é um painel para organizar o uso de ambientes de homologação, oferecido de graça
          por {env.VITE_CONTATO_NOME}.
        </p>
      </Section>
      <Section title="Sua conta">
        <p>
          Você entra com a sua conta do Google e responde pelo que for feito com ela. Administradores
          de uma equipe controlam quem participa dela.
        </p>
      </Section>
      <Section title="O que não pode">
        <p>
          Usar o app para algo ilegal, tentar acessar dados de outra equipe, atacar ou sobrecarregar
          o serviço, ou guardar nele senhas e dados sensíveis fora dos campos de conexão.
        </p>
      </Section>
      <Section title="Seu conteúdo">
        <p>
          O que a equipe cadastra continua sendo dela. Você garante que pode informar esses dados.
        </p>
      </Section>
      <Section title="Sem garantias">
        <p>
          O serviço é oferecido como está. Ele pode ficar fora do ar, mudar ou ser encerrado, e não
          há garantia de que os dados nunca serão perdidos. Na medida permitida pela lei, o
          responsável não responde por prejuízos decorrentes do uso.
        </p>
      </Section>
      <Section title="Encerramento">
        <p>
          Você pode parar de usar quando quiser e pedir a exclusão dos seus dados. Contas que
          descumprirem estes termos podem ser suspensas.
        </p>
      </Section>
      <Section title="Lei aplicável">
        <p>Valem as leis do Brasil.</p>
      </Section>
      <Section title="Contato">
        <p>
          <ContactEmail />
        </p>
      </Section>
    </PublicPage>
  );
}
