import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Prompt } from '../../components/ui/Button';
import { buttonClass } from '../../components/ui/buttonClass';
import { EmptyState } from '../../components/ui/EmptyState';
import { useMember } from '../../lib/auth';
import { defaultProject, useProjects } from './useProjects';

type ProjectNotFoundProps = {
  slug: string;
  /** O projeto estava aberto e sumiu: outra pessoa o arquivou. */
  vanished: boolean;
};

/** O texto é o mesmo para projeto inexistente, arquivado ou de outra equipe. */
export function ProjectNotFound({ slug, vanished }: ProjectNotFoundProps) {
  const member = useMember();
  const { data } = useProjects();
  const target = defaultProject(data ?? [], member?.defaultProjectSlug);
  const heading = useRef<HTMLHeadingElement>(null);

  // Só quando o foco foi junto com a tela antiga (um card, um drawer, um modal): quem está na
  // nav ou no menu continua onde está.
  useEffect(() => {
    if (vanished && document.activeElement === document.body) heading.current?.focus();
  }, [vanished]);

  return (
    <EmptyState
      headingLevel="h1"
      headingRef={heading}
      command={`env status --project=${slug}`}
      title="Projeto não encontrado"
      actions={
        <Link
          to={target ? `/p/${target.slug}` : '/'}
          className={buttonClass({ variant: 'accent' })}
        >
          <Prompt />
          Voltar ao início
        </Link>
      }
    >
      O endereço pode estar errado, ou o projeto foi arquivado.
    </EmptyState>
  );
}
