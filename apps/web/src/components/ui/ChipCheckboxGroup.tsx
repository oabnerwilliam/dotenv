import { Check } from 'lucide-react';
import { Checkbox } from 'radix-ui';
import { useId } from 'react';
import { cn } from '../../lib/cn';
import { LABEL_CLASS } from './fieldParts';

export type ChipOption = {
  value: string;
  /** O que a plataforma não tem mais: o chip avisa e continua marcado até a pessoa desmarcar. */
  missing?: boolean;
};

type ChipCheckboxGroupProps = {
  label: string;
  options: ChipOption[];
  value: string[];
  onValueChange: (value: string[]) => void;
  /** O texto dos chips é um dado (nome de status, de repositório): fonte mono. */
  mono?: boolean;
  /** O que o leitor de tela anuncia depois do rótulo do grupo. */
  describedBy?: string;
};

/**
 * Múltipla escolha em chips (`role="checkbox"`): o mesmo desenho do `ChipRadioGroup`, com `Check`
 * no marcado. A ordem das opções é a de quem chama; o valor guarda a ordem em que a pessoa marcou.
 */
export function ChipCheckboxGroup({
  label,
  options,
  value,
  onValueChange,
  mono,
  describedBy,
}: ChipCheckboxGroupProps) {
  const labelId = useId();

  function toggle(name: string, checked: boolean) {
    onValueChange(checked ? [...value, name] : value.filter((item) => item !== name));
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span id={labelId} className={LABEL_CLASS}>
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        className="flex flex-wrap gap-2"
      >
        {options.map((option) => {
          const checked = value.includes(option.value);
          return (
            <Checkbox.Root
              key={option.value}
              checked={checked}
              onCheckedChange={(next) => toggle(option.value, next === true)}
              data-missing={option.missing || undefined}
              className={cn(
                'inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-sm border border-line-strong px-4 py-1.5 text-left text-[13.5px] font-semibold wrap-anywhere text-fg-soft enabled:hover:bg-surface-hover-2 disabled:cursor-not-allowed disabled:opacity-50',
                mono && 'font-mono',
                'data-[state=checked]:border-livre data-[state=checked]:bg-livre/12 data-[state=checked]:text-livre',
                'data-[missing]:border-uso/60 data-[missing]:bg-uso/10 data-[missing]:text-uso',
              )}
            >
              {checked && (
                <Check aria-hidden="true" size={14} strokeWidth={1.8} className="shrink-0" />
              )}
              <span>{option.value}</span>
              {option.missing && (
                <span className="font-sans text-xs font-medium text-uso">não encontrado</span>
              )}
            </Checkbox.Root>
          );
        })}
      </div>
    </div>
  );
}
