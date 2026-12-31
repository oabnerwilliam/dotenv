import { Link } from 'react-router';
import { Prompt } from '../../../components/ui/Button';
import { buttonClass } from '../../../components/ui/buttonClass';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useProjectNotFound } from '../hooks/useProjectNotFound';
import type { ProjectNotFoundProps } from '../utils/types';

/** O texto é o mesmo para projeto inexistente, arquivado ou de outra equipe. */
export const ProjectNotFound = ({ slug, vanished }: ProjectNotFoundProps) => {
  const { homePath, heading } = useProjectNotFound({ vanished });

  return (
    <EmptyState
      headingLevel="h1"
      headingRef={heading}
      command={`env status --project=${slug}`}
      title="Projeto não encontrado"
      actions={
        <Link to={homePath} className={buttonClass({ variant: 'accent' })}>
          <Prompt />
          Voltar ao início
        </Link>
      }
    >
      O endereço pode estar errado, ou o projeto foi arquivado.
    </EmptyState>
  );
};
