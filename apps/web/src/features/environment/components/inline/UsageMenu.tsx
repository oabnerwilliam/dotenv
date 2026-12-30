// O status na lateral do modal como troca de uso, Livre ou Em uso (história 30). Reservado e
// bloqueado vêm de ações próprias: aqui se muda só o uso que fica por baixo.
import { STATUS_LABEL } from '@env/shared';
import { Check } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { FieldError } from '../../../../components/ui/fieldParts';
import { useUsageMenu } from '../../hooks/useUsageMenu';
import { USAGE_OPTIONS } from '../../utils/constants';
import type { OnlyEnvironmentProps } from '../../utils/types';
import { StatusBadge } from '../StatusBadge';

export const UsageMenu = ({ environment }: OnlyEnvironmentProps) => {
  const { status, usage } = environment;
  const { noteId, errorId, trigger, covered, choose, refusal } = useUsageMenu(environment);

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <StatusBadge
            ref={trigger}
            status={status}
            interactive
            // O nome leva o status que se vê (WCAG 2.5.3).
            aria-label={`Editar uso: ${STATUS_LABEL[status]}`}
          />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            sideOffset={4}
            collisionPadding={16}
            // O Radix nomeia o menu pelo botão ("Editar uso"); aqui ele é a lista de usos.
            aria-labelledby={undefined}
            aria-label="Uso"
            aria-describedby={covered ? noteId : undefined}
            className="z-40 w-72 max-w-[calc(100vw-32px)] rounded-md border border-line-strong bg-surface p-1.5 text-fg shadow-[0_16px_40px_rgb(0_0_0/.55)]"
          >
            {covered && (
              <DropdownMenu.Label
                id={noteId}
                className="px-2.5 py-2 text-[13px] leading-normal font-normal text-fg-soft"
              >
                <strong className="text-fg">
                  Este ambiente está {status === 'reservado' ? 'reservado' : 'bloqueado'}.
                </strong>{' '}
                Aqui você muda só o uso que fica por baixo{' '}
                {status === 'reservado' ? 'da reserva' : 'do bloqueio'}; o status continua{' '}
                {STATUS_LABEL[status]}.
              </DropdownMenu.Label>
            )}
            <DropdownMenu.RadioGroup value={usage} onValueChange={choose}>
              {USAGE_OPTIONS.map((option) => (
                <DropdownMenu.RadioItem
                  key={option.value}
                  value={option.value}
                  data-status={option.status}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 text-sm font-medium select-none focus-visible:-outline-offset-2 data-highlighted:bg-surface-hover-2"
                >
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-(--status)" />
                  {option.label}
                  <DropdownMenu.ItemIndicator className="ml-auto">
                    <Check aria-hidden="true" size={16} strokeWidth={2} />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {refusal && (
        <div role="alert" className="w-full">
          <FieldError id={errorId}>{refusal}</FieldError>
        </div>
      )}
    </>
  );
};
