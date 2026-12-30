import { Banner } from '../../../components/ui/Banner';
import { RetryButton, type RetryProps } from '../../../components/ui/RetryButton';

/** Falhou e não há dado nenhum. O texto não muda durante a nova tentativa. */
export const BoardLoadError = (props: RetryProps) => (
  <Banner
    status="bloqueado"
    title="Não foi possível carregar o board"
    actions={<RetryButton {...props} />}
  >
    Confira sua conexão e tente de novo.
  </Banner>
);
