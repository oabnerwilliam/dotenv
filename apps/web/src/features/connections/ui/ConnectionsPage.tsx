import { PageHeader } from '../../../app/layout/PageHeader';
import { Button } from '../../../components/ui/Button';
import { Panel } from '../../../components/ui/Panel';
import { ConnectionModal } from '../components/ConnectionModal';
import { ConnectionRow } from '../components/ConnectionRow';
import { ConnectionsError } from '../components/ConnectionsError';
import { ConnectionsLoading } from '../components/ConnectionsLoading';
import { ConnectionsStale } from '../components/ConnectionsStale';
import { RemoveConnectionModal } from '../components/RemoveConnectionModal';
import { useConnectionsPage } from '../hooks/useConnectionsPage';

/** Conexões da equipe. Esconder as ações é só aparência: quem recusa é a API. */
export const ConnectionsPage = () => {
  const {
    member,
    data,
    stale,
    failedToLoad,
    loading,
    retry,
    heading,
    rescueRow,
    canManage,
    open,
    close,
    openCreate,
    openEdit,
    openRemove,
  } = useConnectionsPage();

  if (!member) return null;

  return (
    <>
      <PageHeader path="~/equipe/conexoes" title="Conexões" />
      {stale && <ConnectionsStale {...retry} />}
      {failedToLoad && <ConnectionsError {...retry} />}
      {loading && <ConnectionsLoading />}
      {data && (
        <Panel title="Conexões da equipe" headingRef={heading} {...rescueRow}>
          {(headingId) => (
            <>
              <p className="text-sm leading-normal text-fg-soft">
                O .env só lê. Use um token com permissão mínima e somente leitura.
              </p>
              {canManage ? (
                <Button variant="accent" prompt className="md:self-start" onClick={openCreate}>
                  Nova conexão
                </Button>
              ) : (
                <p className="rounded-md border border-line-strong bg-surface px-3.5 py-3 text-[13.5px] text-fg-soft">
                  Só admins criam, editam e removem conexões.
                </p>
              )}
              {data.length === 0 ? (
                <p className="border-t border-line-subtle pt-4 text-sm text-fg-muted">
                  Nenhuma conexão ainda. Conecte a plataforma de código e a de tarefas para o .env
                  descobrir sozinho o que há em cada ambiente.
                </p>
              ) : (
                <ul aria-labelledby={headingId} className="flex flex-col">
                  {data.map((connection) => (
                    <ConnectionRow
                      key={connection.id}
                      connection={connection}
                      canManage={canManage}
                      onEdit={() => openEdit(connection)}
                      onRemove={() => openRemove(connection)}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </Panel>
      )}
      {(open?.kind === 'create' || open?.kind === 'edit') && (
        <ConnectionModal
          connection={open.kind === 'edit' ? open.connection : undefined}
          sectionHeading={heading}
          onClose={close}
        />
      )}
      {open?.kind === 'remove' && (
        <RemoveConnectionModal
          connection={open.connection}
          sectionHeading={heading}
          onClose={close}
        />
      )}
    </>
  );
};
