import type { Project } from '@env/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Select } from '../../components/ui/Select';
import { ProjectCreateModal } from '../../features/projects/components/ProjectCreateModal';

type ProjectSelectProps = {
  projects: Project[] | undefined;
  /** A lista falhou e não há nada para mostrar. */
  failed: boolean;
  current: Project | undefined;
};

function placeholderFor(projects: Project[] | undefined, failed: boolean) {
  if (!projects) return failed ? 'indisponível' : 'carregando…';
  return projects.length === 0 ? 'nenhum' : 'escolher';
}

/**
 * O caminho `~/projetos/atlas` da nav: o único lugar onde se troca de projeto. Escolher outro leva
 * ao board dele; a última linha, "Novo projeto", abre o modal de criação.
 */
export function ProjectSelect({ projects, failed, current }: ProjectSelectProps) {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  return (
    <div className="flex min-w-0 flex-col max-md:basis-[calc(100%-56px)] md:max-w-[440px]">
      <Select
        label="Projeto"
        hideLabel
        compact
        mono
        prefix="~/projetos/"
        value={current?.slug ?? ''}
        placeholder={placeholderFor(projects, failed)}
        // Sem lista não há o que escolher nem como saber se o endereço do projeto novo está livre.
        disabled={!projects}
        options={(projects ?? []).map(({ slug }) => ({ value: slug, label: slug }))}
        onValueChange={(slug) => void navigate(`/p/${slug}`)}
        action={{
          label: 'Novo projeto',
          icon: <Plus aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0" />,
          onSelect: () => setCreating(true),
        }}
      />
      {creating && <ProjectCreateModal onClose={() => setCreating(false)} />}
    </div>
  );
}
