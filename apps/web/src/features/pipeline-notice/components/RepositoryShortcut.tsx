import { Select } from '../../../components/ui/Select';
import { useRepositoryShortcut } from '../hooks/useRepositoryShortcut';
import type { ConnectionPickerProps } from '../utils/types';

/** A lista em si, montada (e pedida à plataforma) só quando o atalho vale. */
export const RepositoryShortcut = ({ provider, authorized, onPick }: ConnectionPickerProps) => {
  const { options, warning } = useRepositoryShortcut({ provider, authorized });

  return (
    <>
      {options.length > 0 && (
        <div className="min-w-0 basis-full">
          <Select
            mono
            label="Escolher da conexão"
            // Sempre sem valor: é um atalho que preenche o campo.
            value=""
            placeholder="Escolha um repositório da conexão"
            options={options}
            onValueChange={onPick}
          />
        </div>
      )}
      {warning && (
        <p role="note" className="basis-full text-[13px] text-fg-muted">
          {warning}
        </p>
      )}
    </>
  );
};
