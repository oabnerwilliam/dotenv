import { Banner } from '../../../components/ui/Banner';
import { RetryButton, type RetryProps } from '../../../components/ui/RetryButton';

/** Falhou ao atualizar: a tela continua com o que já tinha, e a faixa avisa. */
export const ConnectionsStale = (props: RetryProps) => (
  <Banner
    status="bloqueado"
    title="Não foi possível atualizar as conexões"
    actions={<RetryButton {...props} />}
  >
    Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.
  </Banner>
);
