// O campo de pessoa (Dev e QA) da edição do ambiente (fase 2, história 20): um combobox acessível
// (padrão ARIA 1.2, o mesmo do ticket) que sugere os membros da equipe enquanto a pessoa digita.
// Texto livre sempre vale: quem ainda não tem conta continua podendo ser digitado.
import { useEffect, useId, useState, type KeyboardEvent, type Ref } from 'react';
import { cn } from '../../lib/cn';
import { CONTROL_CLASS, FieldError, LABEL_CLASS } from '../ui/fieldParts';

type PersonFieldProps = {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  inputRef?: Ref<HTMLInputElement>;
  /** Os nomes sugeridos (os membros da equipe). */
  suggestions: string[];
  error?: string;
  /** Dica que outro elemento já descreve (a do grupo de campos). */
  describedBy?: string;
  className?: string;
  /** Uma pessoa foi escolhida na lista (além do `onChange`). */
  onPick?: (chosen: string) => void;
  /** O rótulo já está escrito ao lado: aqui ele fica só para o leitor de tela. */
  hideLabel?: boolean;
  /** O nome gravado: enquanto o campo o mostra sem mudança, a lista traz todos. */
  unfilteredValue?: string;
  readOnly?: boolean;
  /** Marca o campo como inválido quando o erro é escrito por quem o usa. */
  invalid?: boolean;
};

// A caixa que abre embaixo do campo, a mesma do ticket.
const POPUP_CLASS =
  'absolute top-[calc(100%+4px)] left-0 z-10 w-max max-w-[min(360px,calc(100vw-80px))] min-w-full rounded-md border border-line-strong bg-surface shadow-[0_16px_40px_rgb(0_0_0/.55)]';

/** As sugestões que combinam com o texto, sem repetição. Quem já digitou o nome inteiro não vê a lista. */
export function filterSuggestions(suggestions: string[], typed: string): string[] {
  const needle = typed.trim().toLocaleLowerCase('pt-BR');
  const unique = [...new Set(suggestions)];
  const matches = unique.filter((name) => name.toLocaleLowerCase('pt-BR').includes(needle));
  const exact = matches.length === 1 && matches[0]!.toLocaleLowerCase('pt-BR') === needle;
  return exact ? [] : matches;
}

export function PersonField({
  label,
  name,
  value,
  onChange,
  onBlur,
  inputRef,
  suggestions,
  error,
  describedBy,
  className,
  onPick,
  hideLabel = false,
  unfilteredValue,
  readOnly = false,
  invalid = false,
}: PersonFieldProps) {
  const id = useId();
  const listId = `${id}-list`;
  const errorId = `${id}-error`;
  const optionId = (index: number) => `${id}-option-${index}`;
  const [open, setOpen] = useState(false);
  const typed = value === unfilteredValue ? '' : value;
  const options = open && !readOnly ? filterSuggestions(suggestions, typed) : [];
  // A opção ativa vale para a lista em que foi escolhida: lista nova começa sem nenhuma ativa.
  const [cursor, setCursor] = useState({ key: '', index: -1 });
  const key = options.join('\n');
  const active = cursor.key === key ? cursor.index : -1;
  const expanded = options.length > 0;

  // A opção marcada pelo teclado acompanha a rolagem da lista.
  useEffect(() => {
    if (active >= 0)
      document.getElementById(optionId(active))?.scrollIntoView?.({ block: 'nearest' });
    // `optionId` só depende do `id`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, id]);

  const pick = (chosen: string) => {
    setOpen(false);
    onChange(chosen);
    onPick?.(chosen);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (!expanded) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const last = options.length - 1;
      const next =
        active < 0 ? (step > 0 ? 0 : last) : (active + step + options.length) % options.length;
      setCursor({ key, index: next });
    } else if (event.key === 'Enter' && expanded && active >= 0) {
      // Escolher não envia o formulário.
      event.preventDefault();
      pick(options[active]!);
    } else if (event.key === 'Escape' && expanded) {
      setOpen(false);
    }
  };

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : LABEL_CLASS}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          ref={inputRef}
          name={name}
          value={value}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
          aria-invalid={error || invalid ? true : undefined}
          readOnly={readOnly}
          aria-describedby={cn(describedBy, error && errorId) || undefined}
          // Lista aberta: o Esc fecha a lista antes do modal (`popupEscape`).
          data-popup-open={expanded}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            onChange(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          onBlur={() => {
            setOpen(false);
            onBlur();
          }}
          className={cn(
            CONTROL_CLASS,
            'h-12',
            error || invalid
              ? 'border-uso'
              : expanded
                ? 'border-accent ring-3 ring-accent/15'
                : 'border-line-strong',
          )}
        />
        <ul
          id={listId}
          role="listbox"
          aria-label={`Sugestões de ${label}`}
          hidden={!expanded}
          className={cn(POPUP_CLASS, 'flex max-h-66 flex-col gap-0.5 overflow-y-auto p-1.5')}
        >
          {options.map((option, index) => (
            // O teclado fica no campo (`aria-activedescendant`): a opção só precisa do clique.
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events
            <li
              key={option}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              // Clicar não tira o foco do campo antes de escolher.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(option)}
              className={cn(
                'flex min-h-11 cursor-pointer items-center rounded-sm px-3 py-1.5 text-sm wrap-anywhere hover:bg-surface-hover-2',
                index === active && 'bg-accent/10 hover:bg-accent/10',
              )}
            >
              {option}
            </li>
          ))}
        </ul>
      </div>
      <span role="status" className="sr-only">
        {expanded ? `${options.length} ${options.length === 1 ? 'sugestão' : 'sugestões'}` : ''}
      </span>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
