import { Check, X } from 'lucide-react';
import { Avatar } from '../../../components/ui/Avatar';
import { Button } from '../../../components/ui/Button';
import { formatDate } from '../../../lib/formatDate';
import type { JoinRequestRowProps } from '../utils/types';
import { Row } from './Row';

export const JoinRequestRow = ({ request, onApprove, onReject }: JoinRequestRowProps) => {
  // O nome acessível começa pelo texto do botão e diz de quem é a linha.
  const who = `${request.user.name} (${request.user.email})`;

  return (
    <Row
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
};
