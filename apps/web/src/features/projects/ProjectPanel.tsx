import type { Project } from '@env/shared';
import { Archive } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/ui/Button';
import { focusTitleOn } from '../../lib/titleFocus';
import { SettingsPanel } from '../settings/components/SettingsPanel';
import { ProjectArchiveModal } from './ProjectArchiveModal';
import { ProjectConnectionsFields } from './ProjectConnectionsFields';
import { ProjectRenameModal } from './ProjectRenameModal';
import { useProject } from './ProjectScope';
import { useProjects } from './useProjects';

const ROW_CLASS =
  'grid min-h-[52px] items-center gap-1 border-line-subtle py-2 md:grid-cols-[120px_minmax(0,1fr)] md:gap-3';

const ROW_CLASS_BORDER =
  'grid min-h-[52px] items-center gap-1 border-t border-line-subtle py-2 md:grid-cols-[120px_minmax(0,1fr)] md:gap-3';

/** O painel "Projeto" das Configurações: dados do projeto, renomear e arquivar. */
export function ProjectPanel() {
  const project = useProject();
  const { data: projects } = useProjects();
  const navigate = useNavigate();
  const [action, setAction] = useState<'rename' | 'archive' | null>(null);
  const close = () => setAction(null);

  // Diz se a pessoa ainda está nesta tela quando a resposta do arquivamento chega.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  function leaveArchived(remaining: Project[]) {
    if (!onScreen.current) return;
    const next = remaining[0];
    // `replace`: o "Voltar" do navegador não leva ao arquivado. `flushSync`: a tela nova entra
    // antes de esta reagir à lista e mostrar "Projeto não encontrado".
    const destination = next ? `/p/${next.slug}` : '/';
    focusTitleOn(destination);
    void navigate(destination, { replace: true, flushSync: true });
  }

  return (
    <SettingsPanel page="projeto">
      {() => (
        <>
          <dl>
            <div className={ROW_CLASS}>
              <dt className="text-[13px] text-fg-muted">Nome:</dt>
              <dd className="text-sm wrap-anywhere">{project.name}</dd>
            </div>
            <div className={ROW_CLASS_BORDER}>
              <dt className="text-[13px] text-fg-muted">Endereço:</dt>
              <dd className="font-mono text-sm wrap-anywhere">{project.slug}</dd>
            </div>
          </dl>
          <ProjectConnectionsFields />
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" onClick={() => setAction('rename')}>
              Renomear
            </Button>
            <Button variant="orange" size="sm" onClick={() => setAction('archive')}>
              <Archive aria-hidden="true" size={16} strokeWidth={1.8} />
              Arquivar
            </Button>
          </div>
          {action === 'rename' && <ProjectRenameModal project={project} onClose={close} />}
          {action === 'archive' && (
            <ProjectArchiveModal
              project={project}
              isLast={projects?.length === 1}
              onClose={close}
              onArchived={leaveArchived}
            />
          )}
        </>
      )}
    </SettingsPanel>
  );
}
