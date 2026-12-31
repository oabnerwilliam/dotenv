import { Banner } from '../../../components/ui/Banner';
import { RetryButton, type RetryProps } from '../../../components/ui/RetryButton';

/** Falhou e não há nada para mostrar. */
export const MembersError = (props: RetryProps) => (
  <Banner
    status="bloqueado"
    title="Não foi possível carregar os membros"
    actions={<RetryButton {...props} />}
  >
    Confira sua conexão e tente de novo.
  </Banner>
);
