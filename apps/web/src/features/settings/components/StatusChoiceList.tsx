import { TriangleAlert } from 'lucide-react';
import { Controller } from 'react-hook-form';
import { ChipCheckboxGroup } from '../../../components/ui/ChipCheckboxGroup';
import { HINT_CLASS } from '../utils/constants';
import type { StatusChoiceListProps } from '../utils/types';

export const StatusChoiceList = ({
  control,
  options,
  missing,
  empty,
  error,
  onChange,
}: StatusChoiceListProps) => (
  <>
    <Controller
      control={control}
      name="releaseStatuses"
      rules={{ onChange }}
      render={({ field }) => (
        <ChipCheckboxGroup
          label="Status que liberam"
          mono
          options={options}
          value={field.value}
          onValueChange={field.onChange}
          describedBy={error ? 'release-statuses-error' : undefined}
        />
      )}
    />
    {missing.length > 0 && (
      <p role="status" className="flex items-start gap-2 text-[13.5px] leading-normal text-fg-soft">
        <TriangleAlert
          aria-hidden="true"
          size={16}
          strokeWidth={1.8}
          className="mt-0.5 shrink-0 text-uso"
        />
        <span>
          {missing.length === 1
            ? 'Um status escolhido não existe mais na plataforma: '
            : 'Alguns status escolhidos não existem mais na plataforma: '}
          <strong className="font-mono font-semibold">{missing.join(', ')}</strong>. Ele não libera
          nada até você escolher outro e salvar.
        </span>
      </p>
    )}
    {empty && <p className={HINT_CLASS}>A plataforma não listou nenhum status para esta chave.</p>}
  </>
);
