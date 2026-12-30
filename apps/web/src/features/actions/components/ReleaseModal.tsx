import { EnvName } from '../../../components/env/EnvName';
import { Field } from '../../../components/ui/Field';
import { FormModal } from '../../settings/components/FormModal';
import { useReleaseModal } from '../hooks/useReleaseModal';
import type { ActionModalProps } from '../utils/types';

export const ReleaseModal = (props: ActionModalProps) => {
  const { environment, sectionHeading } = props;
  const { close, save, submit, register, errors, focusNote, reservedBy } = useReleaseModal(props);

  return (
    <FormModal
      title={
        <>
          Liberar <EnvName name={environment.name} size="md" />
        </>
      }
      actionLabel="Liberar ambiente"
      sendingText="Liberando o ambiente…"
      errorTitle="Não foi possível liberar o ambiente"
      request={save}
      failure={errors.root?.message}
      onSubmit={submit}
      onOpenFocus={focusNote}
      close={close}
      sectionHeading={sectionHeading}
    >
      <p className="text-sm text-fg-soft">
        {reservedBy ? `A reserva de ${reservedBy} termina agora e o ` : 'O uso termina agora e o '}
        <EnvName name={environment.name} size="inline" /> volta para{' '}
        <strong className="text-livre">Livre</strong>. O ticket, o Dev e o QA deixam de aparecer no
        card; as branches ficam.
      </p>
      <Field
        label="Nota (opcional)"
        multiline
        placeholder="Ex.: validação concluída, pode usar"
        error={errors.note?.message}
        {...register('note')}
      />
    </FormModal>
  );
};
