import { useLayoutEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router';
import { PageEnter } from '../app/layout/PageEnter';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ProjectCreateModal } from '../features/projects/components/ProjectCreateModal';
import { useProjects } from '../features/projects/hooks/useProjects';
import { defaultProject } from '../features/projects/utils/functions';
import { useMember } from '../lib/auth';
import { TERMO_EQUIPE } from '../lib/termos';
import { focusTitleOn, useTitleFocus } from '../lib/titleFocus';

/** O `/` de quem é membro: leva a um projeto, ou convida a criar o primeiro. */
export function HomePage() {
  const member = useMember();
  const { data: projects } = useProjects();
  const [creating, setCreating] = useState(false);
  const heading = useTitleFocus();
  // A lista manda: o padrão do `/me` pode ser um projeto que acabou de ser arquivado.
  const target = projects && defaultProject(projects, member?.defaultProjectSlug);
  const destination = target && `/p/${target.slug}`;
  // Com o modal aberto, um projeto que chega em segundo plano não tira a pessoa do que digitou.
  const leaving = creating ? undefined : destination;

  // Se a tela vazia esteve aqui, o que estava focado nela some na troca: o foco vai ao título da
  // página que chega. Abrindo `/` já com projetos, o foco fica como está. No efeito de layout, o
  // pedido fica registrado antes de o `<Navigate>` navegar (num efeito comum).
  const showedEmpty = useRef(false);
  useLayoutEffect(() => {
    if (!member || !projects) return;
    if (!leaving) showedEmpty.current = true;
    else if (showedEmpty.current) focusTitleOn(leaving);
  });

  if (!member || !projects) return null;
  if (leaving) return <Navigate to={leaving} replace />;

  return (
    <>
      <PageEnter>
        <EmptyState
          headingLevel="h1"
          headingRef={heading}
          command="env project list"
          title="Nenhum projeto ainda"
          actions={
            <Button variant="accent" prompt onClick={() => setCreating(true)}>
              Criar projeto
            </Button>
          }
        >
          Crie um projeto para organizar os ambientes de homologação da {TERMO_EQUIPE}.
        </EmptyState>
      </PageEnter>
      {creating && <ProjectCreateModal onClose={() => setCreating(false)} />}
    </>
  );
}
