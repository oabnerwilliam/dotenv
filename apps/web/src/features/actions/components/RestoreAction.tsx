import { Button } from '../../../components/ui/Button';
import { useRestoreAction } from '../hooks/useRestoreAction';
import type { RestoreActionProps } from '../utils/types';

export const RestoreAction = (props: RestoreActionProps) => {
  const { rescueKey, label } = props;
  const { run, isPending, failure } = useRestoreAction(props);

  return (
    <>
      <Button
        variant="ghost"
        size="row"
        // `aria-disabled`, e não `disabled`: o botão não perde o foco durante o envio.
        aria-disabled={isPending}
        // O resgate do foco sabe para qual linha voltar.
        data-restore={rescueKey}
        onClick={run}
        // O nome fica o mesmo durante o envio (o `aria-disabled` diz que está ocupado) e leva o
        // serviço: numa tabela com vários, "Restaurar" sozinho não diz qual.
        aria-label={label}
        className="text-[13px]"
      >
        {isPending ? 'Restaurando…' : 'Restaurar'}
      </Button>
      {failure && (
        <p role="alert" className="text-[13px] text-uso">
          Não foi possível restaurar: {failure}
        </p>
      )}
    </>
  );
};
