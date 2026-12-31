import { Archive } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { SettingsPanel } from '../../settings/components/SettingsPanel';
import { ProjectArchiveModal } from '../components/ProjectArchiveModal';
import { ProjectConnectionsFields } from '../components/ProjectConnectionsFields';
import { ProjectRenameModal } from '../components/ProjectRenameModal';
import { useProjectPanel } from '../hooks/useProjectPanel';
import { ROW_CLASS, ROW_CLASS_BORDER } from '../utils/constants';

/** O painel "Projeto" das Configurações: dados do projeto, renomear e arquivar. */
export const ProjectPanel = () => {
  const { project, isLast, action, close, openRename, openArchive, leaveArchived } =
    useProjectPanel();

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
            <Button variant="ghost" size="sm" onClick={openRename}>
              Renomear
            </Button>
            <Button variant="orange" size="sm" onClick={openArchive}>
              <Archive aria-hidden="true" size={16} strokeWidth={1.8} />
              Arquivar
            </Button>
          </div>
          {action === 'rename' && <ProjectRenameModal project={project} onClose={close} />}
          {action === 'archive' && (
            <ProjectArchiveModal
              project={project}
              isLast={isLast}
              onClose={close}
              onArchived={leaveArchived}
            />
          )}
        </>
      )}
    </SettingsPanel>
  );
};
