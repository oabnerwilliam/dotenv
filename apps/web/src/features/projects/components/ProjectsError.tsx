import { Banner } from '../../../components/ui/Banner';
import { RetryButton } from '../../../components/ui/RetryButton';
import type { ProjectsErrorProps } from '../utils/types';

/** Falhou e não há lista nenhuma: sem uma página abaixo, a faixa é a página. */
export const ProjectsError = ({ pageHasTitle = false, ...props }: ProjectsErrorProps) => (
  <>
    {!pageHasTitle && <h1 className="sr-only">Falha ao carregar os projetos</h1>}
    <Banner
      status="bloqueado"
      title="Não foi possível carregar os projetos"
      actions={<RetryButton {...props} />}
    >
      Confira sua conexão e tente de novo.
    </Banner>
  </>
);
