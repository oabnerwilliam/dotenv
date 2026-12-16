import type { JoinRequest } from '@env/shared';
import { Check, X } from 'lucide-react';
import type { RefObject } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Panel } from '../../components/ui/Panel';
import { formatDate } from '../../lib/formatDate';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { Row } from './Row';

type JoinRequestListProps = {
  requests: JoinRequest[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  onApprove: (request: JoinRequest) => void;
  onReject: (request: JoinRequest) => void;
};

/**
 * Os pedidos de entrada: pessoas que acharam a equipe na busca. Só admin vê. Cada linha diz quem
 * pediu, e o papel só é escolhido ao aprovar.
 */
export function JoinRequestList({
  requests,
  headingRef,
  onApprove,
  onReject,
}: JoinRequestListProps) {
  const rescue = useRescueFocus(() => headingRef.current);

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
              {requests.map((request) => {
                // O nome acessível começa pelo texto do botão e diz de quem é a linha.
                const who = `${request.user.name} (${request.user.email})`;
                return (
                  <Row
                    key={request.id}
                    avatar={<Avatar name={request.user.name} />}
                    title={request.user.name}
                    detail={
                      <>
                        <span className="wrap-anywhere">{request.user.email}</span> · Pediu em{' '}
                        <time dateTime={request.createdAt}>{formatDate(request.createdAt)}</time>
                      </>
                    }
                    actions={
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Recusar o pedido de ${who}`}
                          className="flex-auto md:flex-none"
                          onClick={() => onReject(request)}
                        >
                          <X aria-hidden="true" size={16} strokeWidth={1.8} />
                          Recusar
                        </Button>
                        <Button
                          variant="accent"
                          size="sm"
                          aria-label={`Aprovar o pedido de ${who}`}
                          className="flex-auto md:flex-none"
                          onClick={() => onApprove(request)}
                        >
                          <Check aria-hidden="true" size={16} strokeWidth={1.8} />
                          Aprovar
                        </Button>
                      </>
                    }
                  />
                );
              })}
            </ul>
          </>
        )
      }
    </Panel>
  );
}
