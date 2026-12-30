import { TriangleAlert } from 'lucide-react';
import { Controller } from 'react-hook-form';
import { Button } from '../../../components/ui/Button';
import { ChipCheckboxGroup } from '../../../components/ui/ChipCheckboxGroup';
import type { StatusChoiceUnavailableProps } from '../utils/types';

export const StatusChoiceUnavailable = ({
  control,
  chosen,
  error,
  onChange,
  onRetry,
}: StatusChoiceUnavailableProps) => (
  <>
    <p role="status" className="flex items-start gap-2 text-[13.5px] leading-normal text-fg-soft">
      <TriangleAlert
        aria-hidden="true"
        size={16}
        strokeWidth={1.8}
        className="mt-0.5 shrink-0 text-uso"
      />
      Não foi possível listar os status agora. Nada é liberado por status enquanto a lista não vier.
    </p>
    <Button variant="ghost" className="self-start" onClick={onRetry}>
      Tentar de novo
    </Button>
    {/* Sem a lista, o que já está escolhido continua à vista e pode ser desmarcado. */}
    {chosen.length > 0 && (
      <Controller
        control={control}
        name="releaseStatuses"
        rules={{ onChange }}
        render={({ field }) => (
          <ChipCheckboxGroup
            label="Escolhidos agora"
            mono
            options={chosen.map((value) => ({ value }))}
            value={field.value}
            onValueChange={field.onChange}
            describedBy={error ? 'release-statuses-error' : undefined}
          />
        )}
      />
    )}
  </>
);
