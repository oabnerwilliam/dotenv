// As peças dos dois modais de importação: a linha com caixa de seleção e o resumo da seleção.
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

type CheckRowProps = {
  checked: boolean;
  /** Já cadastrado: a caixa fica marcada e desativada. */
  done?: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  /** Controles ao lado da linha (o tipo do ambiente). Ficam fora do `label`. */
  aside?: ReactNode;
};

export function CheckRow({ checked, done, onChange, children, aside }: CheckRowProps) {
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-subtle px-3 py-1.5 first:border-t-0',
        done && 'opacity-60',
      )}
    >
      <label
        className={cn(
          'flex min-h-11 min-w-0 flex-[1_1_220px] items-center gap-1',
          done ? 'cursor-not-allowed' : 'cursor-pointer',
        )}
      >
        {/* A caixa nativa tem 44px e fica invisível por cima do desenho de 20px: é ela que recebe
            o clique, o foco e o teclado. O desenho segue o estado dela (`peer`). */}
        <span className="relative flex size-11 shrink-0 items-center justify-center">
          <input
            type="checkbox"
            checked={checked || !!done}
            disabled={done}
            onChange={(event) => onChange(event.target.checked)}
            className="peer absolute inset-0 size-full cursor-[inherit] appearance-none opacity-0"
          />
          <span
            aria-hidden="true"
            className="flex size-5 items-center justify-center rounded-sm border border-line-strong text-transparent peer-checked:border-accent peer-checked:bg-accent peer-checked:text-bg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
          >
            <Check size={14} strokeWidth={3} />
          </span>
        </span>
        <span className="min-w-0 wrap-anywhere">{children}</span>
      </label>
      {aside}
    </li>
  );
}

/** O que a lista tem de novo e quantas vagas restam, em região `status` para o leitor de tela. */
export function SelectionSummary({
  selected,
  total,
  vacancies,
  noun,
}: {
  selected: number;
  total: number;
  vacancies: number;
  /** Plural, para a nota de limite: "serviços". */
  noun: string;
}) {
  const over = selected - vacancies;
  return (
    <div className="flex flex-col gap-1.5">
      <p role="status" className="flex flex-wrap justify-between gap-x-4 text-[13px] text-fg-soft">
        <span>
          {selected} de {total} selecionados
        </span>
        <span>{vacancies === 1 ? 'Resta 1 vaga' : `Restam ${vacancies} vagas`}</span>
      </p>
      {over > 0 && (
        <p className="text-[13px] text-uso">
          O projeto não comporta tantos {noun}. Desmarque {over}.
        </p>
      )}
    </div>
  );
}

export const LIST_CLASS = 'flex flex-col rounded-md border border-line-subtle';
