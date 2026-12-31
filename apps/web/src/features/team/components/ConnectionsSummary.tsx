import { CONNECTION_KIND_LABEL, type ConnectionView } from '@env/shared';
import { ConnectionState } from '../../connections/components/ConnectionState';
import { useConnections } from '../../connections/hooks/useConnections';
import { SummaryPanel } from './SummaryPanel';

export const ConnectionsSummary = () => (
  <SummaryPanel
    title="Conexões"
    loadingText="Carregando conexões"
    query={useConnections()}
    link={{ to: '/equipe/conexoes', label: 'Ver conexões' }}
  >
    {(connections: ConnectionView[], headingId) =>
      connections.length === 0 ? (
        <p className="text-[13.5px] text-fg-muted">Nenhuma conexão ainda.</p>
      ) : (
        <ul aria-labelledby={headingId} className="flex flex-col">
          {connections.map(({ id, name, kind, providerName, state }) => (
            <li
              key={id}
              className="flex min-h-13 flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-subtle py-2.5"
            >
              <div className="flex min-w-0 flex-1 basis-55 flex-col gap-0.5">
                <p className="text-sm font-semibold wrap-anywhere">{name}</p>
                <p className="text-[13px] wrap-anywhere text-fg-muted">
                  {CONNECTION_KIND_LABEL[kind]} · {providerName}
                </p>
              </div>
              <ConnectionState state={state} />
            </li>
          ))}
        </ul>
      )
    }
  </SummaryPanel>
);
