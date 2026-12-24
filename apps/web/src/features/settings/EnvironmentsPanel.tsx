import { ENV_TYPE_LABEL, ENVIRONMENT_LIMIT, type Environment } from '@env/shared';
import { Archive, Download } from 'lucide-react';
import { useRef, useState } from 'react';
import { EnvName } from '../../components/env/EnvName';
import { Button } from '../../components/ui/Button';
import { Tag } from '../../components/ui/Tag';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { useProjectConnections } from '../projects/useProjectConnections';
import { ArchiveEnvironmentModal } from './ArchiveEnvironmentModal';
import { ENVIRONMENT_LIMIT_MESSAGE } from './environmentLimit';
import { EnvironmentModal } from './EnvironmentModal';
import { ImportEnvironmentsModal } from './ImportEnvironmentsModal';
import { AddButton, EmptyList, OptionalData, ROW_CLASS, Values } from './RecordList';
import { SettingsPanel } from './SettingsPanel';
import { PanelStates } from './SettingsStates';
import { useEnvironments } from './useEnvironments';

// As classes são escritas por inteiro: o Tailwind só gera o que encontra no código. As colunas
// valem pela largura do painel (672px), não da janela.
const COLUMNS = '@2xl:grid @2xl:grid-cols-[minmax(0,1.1fr)_120px_minmax(0,1.4fr)_224px]';

/** O modal aberto, com o ambiente como estava no momento do clique. */
type Open = { kind: 'create' | 'import' } | { kind: 'edit' | 'archive'; environment: Environment };

export function EnvironmentsPanel() {
  const query = useEnvironments();
  const hasCodeConnection = !!useProjectConnections().data?.code;
  const heading = useRef<HTMLHeadingElement>(null);
  // Os modais ficam fora do painel: continuam abertos mesmo quando a linha de origem some.
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  // A linha com o foco saiu da lista numa atualização: ele vai para o título.
  const rescueRow = useRescueFocus(() => heading.current);
  const { data } = query;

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
                        className={`hidden min-h-8 items-center gap-3 text-xs text-fg-muted ${COLUMNS}`}
                      >
                        <span>Nome</span>
                        <span>Tipo</span>
                        <span>Ambiente no pipeline</span>
                      </div>
                      <ul aria-labelledby={headingId}>
                        {data.map((environment) => (
                          <Row
                            key={environment.id}
                            environment={environment}
                            onEdit={() => setOpen({ kind: 'edit', environment })}
                            onArchive={() => setOpen({ kind: 'archive', environment })}
                          />
                        ))}
                      </ul>
                    </>
                  )}
                </div>
                {data.length === 0 && <EmptyList>Nenhum ambiente cadastrado.</EmptyList>}
                <AddButton
                  label="Novo ambiente"
                  // A lista só traz os ativos, que são os que contam no limite.
                  blocked={data.length >= ENVIRONMENT_LIMIT ? ENVIRONMENT_LIMIT_MESSAGE : undefined}
                  onClick={() => setOpen({ kind: 'create' })}
                />
                {hasCodeConnection && (
                  <Button
                    variant="ghost"
                    className="w-full"
                    aria-disabled={data.length >= ENVIRONMENT_LIMIT ? true : undefined}
                    onClick={() => {
                      if (data.length < ENVIRONMENT_LIMIT) setOpen({ kind: 'import' });
                    }}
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
}

type RowProps = { environment: Environment; onEdit: () => void; onArchive: () => void };

function Row({ environment, onEdit, onArchive }: RowProps) {
  const { name, type, pipelineEnvironment } = environment;

  return (
    <li data-fall="" className={`${ROW_CLASS} ${COLUMNS}`}>
      <div className="w-full min-w-0 text-sm wrap-anywhere">
        <EnvName name={name} size="inline" />
      </div>
      <Values
        contents="@2xl:contents"
        labelClass="@2xl:sr-only"
        items={[
          { label: 'Tipo', content: <Tag>{ENV_TYPE_LABEL[type]}</Tag> },
          { label: 'Ambiente no pipeline', content: <OptionalData value={pipelineEnvironment} /> },
        ]}
      />
      <div className="flex w-full flex-wrap gap-2 @2xl:justify-end">
        <Button
          variant="ghost"
          size="row"
          aria-label={`Editar ${name}`}
          className="flex-auto @2xl:flex-none"
          onClick={onEdit}
        >
          Editar
        </Button>
        <Button
          variant="orange"
          size="row"
          aria-label={`Arquivar ${name}`}
          className="flex-auto @2xl:flex-none"
          onClick={onArchive}
        >
          <Archive aria-hidden="true" size={16} strokeWidth={1.8} />
          Arquivar
        </Button>
      </div>
    </li>
  );
}
