import { useRestoreDev } from '../hooks/useRestoreDev';
import type { RestoreDevButtonProps } from '../utils/types';
import { RestoreAction } from './RestoreAction';

/** O mesmo que o `RestoreButton`, para o Dev: ele volta ao responsável do ticket e a segui-lo. */
export const RestoreDevButton = ({ environment, onChanged }: RestoreDevButtonProps) => {
  const restore = useRestoreDev(environment, { onChanged });

  return (
    <RestoreAction
      environment={environment}
      restore={restore}
      rescueKey="dev"
      label="Restaurar o Dev do ticket"
    />
  );
};
