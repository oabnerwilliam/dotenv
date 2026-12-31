import { Panel } from '../../../components/ui/Panel';
import { useJoinRequestList } from '../hooks/useJoinRequestList';
import type { JoinRequestListProps } from '../utils/types';
import { JoinRequestRow } from './JoinRequestRow';

/**
 * Os pedidos de entrada: pessoas que acharam a equipe na busca. Só admin vê. Cada linha diz quem
 * pediu, e o papel só é escolhido ao aprovar.
 */
export const JoinRequestList = ({
  requests,
  headingRef,
  onApprove,
  onReject,
}: JoinRequestListProps) => {
  const { rescue } = useJoinRequestList({ headingRef });

  return (
    <Panel
      title={
        <>
          Pedidos de entrada
          {requests.length > 0 && (
            <span className="ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-accent/16 px-2 font-mono text-[13px] text-accent">
              {requests.length}
            </span>
          )}
        </>
      }
      headingRef={headingRef}
      {...rescue}
    >
      {(headingId) =>
        requests.length === 0 ? (
          <p className="border-t border-line-subtle pt-4 text-sm leading-normal text-fg-muted">
            Nenhum pedido esperando. A equipe só recebe pedidos se estiver liberada na busca (Visão
            geral).
          </p>
        ) : (
          <>
            <p className="text-sm leading-normal text-fg-soft">
              Pessoas que acharam a equipe na busca. Ao aprovar, você escolhe o papel.
            </p>
            <ul aria-labelledby={headingId} className="flex flex-col">
              {requests.map((request) => (
                <JoinRequestRow
                  key={request.id}
                  request={request}
                  onApprove={onApprove}
                  onReject={onReject}
                />
              ))}
            </ul>
          </>
        )
      }
    </Panel>
  );
};
