// O campo "Ticket" de Reservar e do modal do ambiente (fase 2, histórias 11 e 30). Com conexão de tarefas, é um
// combobox que busca tickets no gerenciador enquanto a pessoa digita; escolher um o liga ao
// gerenciador (título e status deixam de ser digitados). Sem conexão, é o campo de texto de
// sempre. Digitar a chave sem escolher continua valendo (ticket manual).
import type { TrackerTicket } from '@env/shared';
import { Link2, Search, TriangleAlert } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { cn } from '../../lib/cn';
import { useTicketSearch } from '../../features/tickets/hooks/useTicketSearch';
import { SEARCH_MIN } from '../../features/tickets/utils/constants';
import { buttonClass } from '../ui/buttonClass';
import { CONTROL_CLASS, FieldError, LABEL_CLASS } from '../ui/fieldParts';

/** O ticket ligado, como o formulário o guarda. */
export type LinkedTicket = { key: string; title: string | null; status: string | null };

type TicketFieldProps = {
  label: string;
  /** O rótulo do ticket ligado, quando não é o mesmo do campo (no modal do ambiente, "Ticket" e não "Chave"). */
  linkedLabel?: string;
  /** Dica do campo de texto (o ticket ligado tem a sua); vazia, não aparece. */
  hint: string;
  placeholder: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  inputRef: Ref<HTMLInputElement>;
  error?: string;
  /** O ticket escolhido na busca; `null` enquanto é digitado. */
  linked: LinkedTicket | null;
  onLink: (ticket: TrackerTicket) => void;
  /** "Digitar à mão": volta ao texto com os mesmos valores. */
  onUnlink: () => void;
  /** O rótulo do ticket ligado já está escrito ao lado: fica só para o leitor de tela. */
  hideLinkedLabel?: boolean;
  readOnly?: boolean;
  /** Marca o campo como inválido quando o erro é escrito por quem o usa. */
  invalid?: boolean;
  /** Um texto de fora que descreve o campo (o erro ou o aviso de quem o usa). */
  describedBy?: string;
};

// A caixa que abre embaixo do campo: a lista e o aviso.
const POPUP_CLASS =
  'absolute top-[calc(100%+4px)] left-0 z-10 w-max max-w-[min(360px,calc(100vw-80px))] min-w-full rounded-md border border-line-strong bg-surface shadow-[0_16px_40px_rgb(0_0_0/.55)]';

const LINKED_HINT = 'Título e status vêm do gerenciador de tarefas e se atualizam sozinhos.';

export function TicketField(props: TicketFieldProps) {
  const { linked, onUnlink, label, linkedLabel = label, hideLinkedLabel, error } = props;
  const id = useId();
  // Depois de "Digitar à mão", o foco vai para o campo assim que ele reaparece; depois de escolher
  // um ticket, para "Digitar à mão" (o campo some, e o foco não pode se perder).
  const focusWhenShown = useRef(false);
  const focusUnlinkWhenShown = useRef(false);

  if (linked) {
    const labelId = `${id}-label`;
    const hintId = `${id}-hint`;
    const errorId = `${id}-error`;
    return (
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={cn(hintId, error && errorId, props.describedBy)}
        className="flex min-w-0 flex-col gap-1.5"
      >
        <span id={labelId} className={hideLinkedLabel ? 'sr-only' : LABEL_CLASS}>
          {linkedLabel}
        </span>
        <div className="flex flex-col items-stretch gap-3 rounded-sm border border-line-strong bg-surface-2 px-3 py-2.5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <Link2
                aria-hidden="true"
                size={14}
                strokeWidth={2}
                className="shrink-0 text-accent"
              />
              <span className="font-mono text-sm font-semibold wrap-anywhere">{linked.key}</span>
              {linked.status && <StatusTag status={linked.status} />}
            </span>
            {linked.title && <span className="text-sm wrap-anywhere">{linked.title}</span>}
          </div>
          <button
            type="button"
            ref={(node) => {
              // O formulário leva o foco ao campo com erro: com o ticket ligado, é este botão.
              assignRef(props.inputRef, node as unknown as HTMLInputElement | null);
              if (node && focusUnlinkWhenShown.current) {
                focusUnlinkWhenShown.current = false;
                node.focus();
              }
            }}
            className={buttonClass({ variant: 'ghost', size: 'sm' })}
            onClick={() => {
              focusWhenShown.current = true;
              onUnlink();
            }}
          >
            Digitar à mão
          </button>
        </div>
        <p id={hintId} className="text-[12.5px] wrap-anywhere text-fg-muted">
          {LINKED_HINT}
        </p>
        {error && <FieldError id={errorId}>{error}</FieldError>}
      </div>
    );
  }

  return (
    <SearchInput
      {...props}
      onLink={(ticket) => {
        focusUnlinkWhenShown.current = true;
        props.onLink(ticket);
      }}
      id={id}
      inputRef={(node) => {
        assignRef(props.inputRef, node);
        if (node && focusWhenShown.current) {
          focusWhenShown.current = false;
          node.focus();
        }
      }}
    />
  );
}

function StatusTag({ status }: { status: string }) {
  return (
    <span className="inline-block rounded-sm border border-line-strong px-2 py-0.5 font-mono text-xs font-medium wrap-anywhere text-fg-soft">
      <span className="sr-only">Status: </span>
      {status}
    </span>
  );
}

function SearchInput({
  id,
  label,
  hint,
  placeholder,
  name,
  value,
  onChange,
  onBlur,
  inputRef,
  error,
  onLink,
  readOnly = false,
  invalid = false,
  describedBy: outside,
}: TicketFieldProps & { id: string }) {
  const [open, setOpen] = useState(false);
  const search = useTicketSearch(value, open);
  const { searchable, status, tickets } = search;
  // A opção ativa vale para a lista em que foi escolhida: lista nova começa sem nenhuma ativa
  // (até a pessoa descer com as setas).
  const [cursor, setCursor] = useState({ list: tickets, index: -1 });
  const active = cursor.list === tickets ? cursor.index : -1;
  const setActive = (index: number) => setCursor({ list: tickets, index });
  const typedEnough = value.trim().length >= SEARCH_MIN;
  // Com um erro ou aviso de quem usa na tela (`outside`), a lista não abre por cima dele.
  const expanded = !readOnly && !outside && searchable && open && typedEnough && status !== 'idle';
  const options = expanded && status === 'ready' ? tickets : [];
  // Sem opções para mostrar, a lista aberta vira um aviso.
  const notice =
    !expanded || options.length > 0
      ? null
      : status === 'ready'
        ? 'empty'
        : status === 'error'
          ? 'error'
          : 'loading';
  const noticeText =
    notice === 'loading'
      ? 'Buscando no gerenciador de tarefas…'
      : notice === 'error'
        ? 'Não foi possível buscar no gerenciador de tarefas. Digite a chave e o título.'
        : notice === 'empty'
          ? `Nenhum ticket encontrado para “${search.query}”. A chave digitada vale mesmo assim.`
          : '';
  const listId = `${id}-list`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const optionId = (index: number) => `${id}-option-${index}`;

  const pick = (ticket: TrackerTicket) => {
    setOpen(false);
    onLink(ticket);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!searchable) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (options.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const last = options.length - 1;
      // Da primeira para cima vai à última, e da última para baixo volta à primeira.
      if (active < 0) setActive(step > 0 ? 0 : last);
      else setActive((active + step + options.length) % options.length);
    } else if (event.key === 'Enter' && expanded && active >= 0 && options[active]) {
      // Escolher não envia o formulário.
      event.preventDefault();
      pick(options[active]);
    } else if (event.key === 'Escape' && expanded) {
      setOpen(false);
    }
  };

  const describedBy = cn(hint && hintId, error && errorId, outside) || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      <div className="relative">
        {searchable && (
          <Search
            aria-hidden="true"
            size={16}
            strokeWidth={2}
            className="pointer-events-none absolute top-4 left-3 text-fg-muted"
          />
        )}
        <input
          id={id}
          ref={inputRef}
          name={name}
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error || invalid ? true : undefined}
          aria-describedby={describedBy}
          readOnly={readOnly}
          {...(searchable
            ? {
                role: 'combobox',
                'aria-autocomplete': 'list' as const,
                'aria-expanded': options.length > 0,
                // Lista ou aviso aberto: o Esc fecha o aviso antes do modal (`popupEscape`).
                'data-popup-open': expanded,
                'aria-controls': listId,
                'aria-activedescendant':
                  expanded && active >= 0 && options[active] ? optionId(active) : undefined,
              }
            : {})}
          onChange={(event) => {
            onChange(event.target.value);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            setOpen(false);
            onBlur();
          }}
          className={cn(
            CONTROL_CLASS,
            'h-12 font-mono placeholder:font-sans placeholder:text-fg-muted',
            searchable && 'pl-9',
            error || invalid
              ? 'border-uso'
              : expanded
                ? 'border-accent ring-3 ring-accent/15'
                : 'border-line-strong',
          )}
        />
        {notice && (
          // O aviso é só visual: o leitor de tela o ouve pela região de status abaixo. Fica fora
          // da lista, que só pode ter opções.
          <div aria-hidden="true" className={cn(POPUP_CLASS, 'p-1.5')}>
            <Note
              icon={
                notice === 'error' ? (
                  <TriangleAlert size={16} strokeWidth={2} className="text-bloqueado" />
                ) : notice === 'loading' ? (
                  <Search size={16} strokeWidth={2} />
                ) : undefined
              }
              strong={notice === 'error'}
            >
              {noticeText}
            </Note>
          </div>
        )}
        {searchable && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Tickets encontrados"
            hidden={options.length === 0}
            className={cn(POPUP_CLASS, 'flex max-h-66 flex-col gap-0.5 overflow-y-auto p-1.5')}
          >
            {options.map((ticket, index) => (
              // O teclado fica no campo (`aria-activedescendant`, padrão ARIA do combobox): a
              // opção só precisa do clique.
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events
              <li
                key={ticket.key}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                // Clicar não tira o foco do campo antes de escolher.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(ticket)}
                className={cn(
                  'flex min-h-13 cursor-pointer flex-col justify-center gap-0.5 rounded-sm px-3 py-1.5 hover:bg-surface-hover-2',
                  index === active && 'bg-accent/10 hover:bg-accent/10',
                )}
              >
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'font-mono text-sm font-semibold',
                      index === active && 'text-accent',
                    )}
                  >
                    {ticket.key}
                  </span>
                  <StatusTag status={ticket.status} />
                </span>
                {ticket.title && (
                  <span className="truncate text-[13px] text-fg-soft">{ticket.title}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {searchable && (
        <span role="status" className="sr-only">
          {options.length > 0
            ? `${options.length} ${options.length === 1 ? 'ticket encontrado' : 'tickets encontrados'}`
            : noticeText}
        </span>
      )}
      {hint && (
        <p id={hintId} className="text-[12.5px] wrap-anywhere text-fg-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

function Note({
  icon,
  strong = false,
  children,
}: {
  icon?: ReactNode;
  strong?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex min-h-11 items-center gap-2 px-3 py-1.5 text-[13px] leading-snug wrap-anywhere',
        strong ? 'text-fg' : 'text-fg-muted',
      )}
    >
      {icon && <span className="flex shrink-0 text-fg-muted">{icon}</span>}
      <span>{children}</span>
    </div>
  );
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}
