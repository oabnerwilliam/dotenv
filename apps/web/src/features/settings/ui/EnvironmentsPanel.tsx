import { Download } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { AddButton } from '../components/AddButton';
import { ArchiveEnvironmentModal } from '../components/ArchiveEnvironmentModal';
import { EmptyList } from '../components/EmptyList';
import { EnvironmentModal } from '../components/EnvironmentModal';
import { EnvironmentRecordRow } from '../components/EnvironmentRecordRow';
import { ImportEnvironmentsModal } from '../components/ImportEnvironmentsModal';
import { PanelStates } from '../components/PanelStates';
import { SettingsPanel } from '../components/SettingsPanel';
import { useEnvironmentsPanel } from '../hooks/useEnvironmentsPanel';
import { ENVIRONMENT_COLUMNS } from '../utils/constants';

export const EnvironmentsPanel = () => {
  const {
    query,
    data,
    heading,
    rescueRow,
    hasCodeConnection,
    full,
    addBlocked,
    open,
    close,
    openCreate,
    openImport,
    openEdit,
    openArchive,
  } = useEnvironmentsPanel();

  return (
    <>
      <SettingsPanel page="ambientes" headingRef={heading}>
        {(headingId) => (
          <>
            <PanelStates query={query} subject="os ambientes" skeleton="rows" heading={heading} />
            {data && (
              <>
                <div {...rescueRow} className="@container empty:hidden">
                  {data.length > 0 && (
                    <>
                      <div
                        aria-hidden="true"
                        className={`hidden min-h-8 items-center gap-3 text-xs text-fg-muted ${ENVIRONMENT_COLUMNS}`}
                      >
                        <span>Nome</span>
                        <span>Tipo</span>
                        <span>Ambiente no pipeline</span>
                      </div>
                      <ul aria-labelledby={headingId}>
                        {data.map((environment) => (
                          <EnvironmentRecordRow
                            key={environment.id}
                            environment={environment}
                            onEdit={() => openEdit(environment)}
                            onArchive={() => openArchive(environment)}
                          />
                        ))}
                      </ul>
                    </>
                  )}
                </div>
                {data.length === 0 && <EmptyList>Nenhum ambiente cadastrado.</EmptyList>}
                <AddButton label="Novo ambiente" blocked={addBlocked} onClick={openCreate} />
                {hasCodeConnection && (
                  <Button
                    variant="ghost"
                    className="w-full"
                    aria-disabled={full ? true : undefined}
                    onClick={openImport}
                  >
                    <Download aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0" />
                    Importar da plataforma
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </SettingsPanel>
      {open?.kind === 'import' && (
        <ImportEnvironmentsModal sectionHeading={heading} onClose={close} />
      )}
      {(open?.kind === 'create' || open?.kind === 'edit') && (
        <EnvironmentModal
          environment={open.kind === 'edit' ? open.environment : undefined}
          sectionHeading={heading}
          onClose={close}
        />
      )}
      {open?.kind === 'archive' && (
        <ArchiveEnvironmentModal
          environment={open.environment}
          sectionHeading={heading}
          onClose={close}
        />
      )}
    </>
  );
};
