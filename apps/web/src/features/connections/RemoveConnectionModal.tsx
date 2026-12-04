import type { ConnectionView } from '@env/shared';
import { Trash2 } from 'lucide-react';
import type { RefObject } from 'react';
import { ConfirmModal, Question, Warning } from '../../components/ui/ConfirmModal';
import { useModalClose } from '../../components/ui/useModalClose';
import { useRemoveConnection } from './useConnections';

type RemoveConnectionModalProps = {
  /** A conexão como estava na abertura. */
  connection: ConnectionView;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export function RemoveConnectionModal({
  connection,
  sectionHeading,
  onClose,
}: RemoveConnectionModalProps) {
  const close = useModalClose(onClose);
  const remove = useRemoveConnection(connection.id, () => close.succeed(true));

  return (
    <ConfirmModal
      title="Remover conexão"
      action={{
        label: 'Remover conexão',
        variant: 'orange',
        icon: <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />,
        run: (options) => remove.mutate(undefined, options),
      }}
      request={remove}
      sendingText="Removendo a conexão…"
      errorTitle="Não foi possível remover a conexão"
      close={close}
      sectionHeading={sectionHeading}
    >
      <Question>
        Remover a conexão <strong>{connection.name}</strong>?
      </Question>
      <Warning>
        O token salvo é apagado. Para voltar, será preciso colar um novo. Não dá para desfazer.
      </Warning>
    </ConfirmModal>
  );
}
