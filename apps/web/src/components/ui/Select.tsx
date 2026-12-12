import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { Select as SelectPrimitive } from 'radix-ui';
import { useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { cn } from '../../lib/cn';
import { cspNonce } from '../../lib/csp';
import { Backdrop } from './Backdrop';
import { CONTROL_CLASS, FieldError, LABEL_CLASS } from './fieldParts';

// Classes próprias, sem a caixa dos campos: fundo, altura e letra são outros.
const COMPACT_CLASS =
  'h-11 w-full min-w-0 rounded-sm border bg-surface pr-2.5 pl-3 text-[13px] font-semibold text-fg disabled:cursor-not-allowed disabled:opacity-50 md:min-w-[220px]';

const SCROLL_CLASS = 'flex h-6 items-center justify-center text-fg-muted';

const ITEM_CLASS =
  'flex min-h-11 shrink-0 cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-1.5 text-sm select-none focus-visible:-outline-offset-2 data-highlighted:bg-surface-hover-2';

/**
 * O valor interno da linha de ação. Tem sublinhado, que nenhum slug aceita, então não colide com
 * uma opção de verdade.
 */
const ACTION_VALUE = '__acao__';

type SelectProps = {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** `value` nunca pode ser `''`: o Radix reserva o texto vazio para "nada escolhido". */
  options: { value: string; label: string }[];
  mono?: boolean;
  /** Esconde o rótulo na tela; o leitor de tela continua lendo. */
  hideLabel?: boolean;
  disabled?: boolean;
  error?: string;
  /** Texto fixo antes do valor, no gatilho. É enfeite: o leitor de tela não o lê. */
  prefix?: string;
  /** Mostrado quando `value` é `''`, ou seja, sem escolha. */
  placeholder?: string;
  /** O que a lista mostra quando não há opção nenhuma. */
  emptyText?: string;
  /** Gatilho de 44px, mono e do tamanho do valor: o seletor de projeto da nav. */
  compact?: boolean;
  /**
   * Uma linha no fim da lista, depois de um separador, que faz algo em vez de escolher um valor
   * (o "Novo projeto" da nav). Escolhê-la não muda o valor nem chama `onValueChange`.
   */
  action?: { label: string; icon?: ReactNode; onSelect: () => void };
  ref?: Ref<HTMLButtonElement>;
  onBlur?: () => void;
};

export function Select({
  label,
  value,
  onValueChange,
  options,
  mono,
  hideLabel,
  disabled,
  error,
  prefix,
  placeholder,
  emptyText = 'Nenhuma opção.',
  compact,
  action,
  ref,
  onBlur,
}: SelectProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const [open, setOpen] = useState(false);
  // A ação espera a lista fechar: assim o que ela abrir já encontra o foco de volta no gatilho.
  const actionChosen = useRef(false);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={cn(LABEL_CLASS, hideLabel && 'sr-only')}>
        {label}
      </label>
      <SelectPrimitive.Root
        value={value}
        onValueChange={(next) => {
          if (next === ACTION_VALUE) actionChosen.current = true;
          else onValueChange(next);
        }}
        open={open}
        onOpenChange={setOpen}
        disabled={disabled}
      >
        <SelectPrimitive.Trigger
          id={id}
          ref={ref}
          // Ao abrir, o foco vai para a lista: isso não é "sair do campo".
          onBlur={() => {
            if (!open) onBlur?.();
          }}
          // No seletor compacto, escolher é navegar: uma letra solta não pode trocar de projeto
          // (WCAG 3.2.2). Com `preventDefault`, o Radix pula o tratamento dele; por isso só as
          // letras, e nunca o espaço, que abre a lista.
          onKeyDown={(event) => {
            if (!compact || event.ctrlKey || event.altKey || event.metaKey) return;
            if (event.key.length === 1 && event.key !== ' ') event.preventDefault();
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            compact ? COMPACT_CLASS : cn(CONTROL_CLASS, 'h-12 gap-2'),
            'group flex cursor-pointer items-center text-left data-[state=open]:border-accent data-[state=open]:ring-[3px] data-[state=open]:ring-accent/15',
            error ? 'border-uso' : 'border-line-strong',
            mono && 'font-mono',
          )}
        >
          {prefix && (
            <span aria-hidden="true" className="shrink-0 font-normal text-fg-muted">
              {prefix}
            </span>
          )}
          <span
            className={cn('min-w-0 flex-1 truncate', value === '' && 'font-normal text-fg-muted')}
          >
            <SelectPrimitive.Value placeholder={placeholder} />
          </span>
          <SelectPrimitive.Icon asChild>
            <ChevronDown
              aria-hidden="true"
              size={16}
              strokeWidth={1.8}
              className="ml-1.5 shrink-0 text-fg-muted group-data-[state=open]:rotate-180 group-data-[state=open]:text-accent"
            />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>

        {open && (
          <SelectPrimitive.Portal>
            {/* `z-40`: acima do modal, quando o select está dentro de um. */}
            <Backdrop className="z-40" />
          </SelectPrimitive.Portal>
        )}
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            // `popper` põe a lista abaixo do gatilho (o padrão do Radix a sobrepõe).
            position="popper"
            sideOffset={6}
            onCloseAutoFocus={() => {
              if (!actionChosen.current) return;
              actionChosen.current = false;
              action?.onSelect();
            }}
            className={cn(
              // `z-50` fica acima de drawer e modal.
              'z-50 max-h-(--radix-select-content-available-height) w-(--radix-select-trigger-width) overflow-hidden rounded-md border border-line-strong bg-surface p-1.5 text-fg shadow-[0_16px_40px_rgb(0_0_0/.55)]',
              // A lista do seletor compacto é estreita: nomes longos quebram em vez de sumir.
              compact && 'break-all',
              mono && 'font-mono',
            )}
          >
            {/* Setas nas pontas: dizem que a lista continua para cima ou para baixo (o Radix só as
                mostra quando há o que rolar). */}
            <SelectPrimitive.ScrollUpButton className={SCROLL_CLASS}>
              <ChevronUp aria-hidden="true" size={16} strokeWidth={1.8} />
            </SelectPrimitive.ScrollUpButton>
            <SelectPrimitive.Viewport nonce={cspNonce} className="flex flex-col gap-0.5">
              {options.length === 0 && !action && (
                <p className="px-3 py-2.5 text-sm font-normal text-fg-muted">{emptyText}</p>
              )}
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  // O contorno de foco entra para dentro, senão a lista o corta.
                  className={cn(
                    ITEM_CLASS,
                    'data-[state=checked]:bg-accent/10 data-[state=checked]:font-semibold data-[state=checked]:text-accent',
                  )}
                >
                  {/* O Radix descarta o `className` do `ItemText`: a quebra vai na caixa. */}
                  <span className="min-w-0 wrap-anywhere">
                    <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  </span>
                  <SelectPrimitive.ItemIndicator className="shrink-0">
                    <Check aria-hidden="true" size={16} strokeWidth={1.8} />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
              {action && (
                <>
                  {options.length > 0 && (
                    // O Radix o esconde do leitor de tela; o papel é para quem testa a lista.
                    <SelectPrimitive.Separator role="separator" className="my-1 h-px bg-line" />
                  )}
                  {/* No grupo "Ações", o leitor de tela anuncia a linha como ação, não como mais
                      uma opção; na tela, o separador já faz esse papel. */}
                  <SelectPrimitive.Group>
                    <SelectPrimitive.Label className="sr-only">Ações</SelectPrimitive.Label>
                    <SelectPrimitive.Item
                      value={ACTION_VALUE}
                      // A ação é texto de interface, não dado: Inter, mesmo numa lista mono.
                      className={cn(
                        ITEM_CLASS,
                        'justify-start gap-2 font-sans font-medium break-normal text-fg-muted',
                      )}
                    >
                      {action.icon}
                      <SelectPrimitive.ItemText>{action.label}</SelectPrimitive.ItemText>
                    </SelectPrimitive.Item>
                  </SelectPrimitive.Group>
                </>
              )}
            </SelectPrimitive.Viewport>
            <SelectPrimitive.ScrollDownButton className={SCROLL_CLASS}>
              <ChevronDown aria-hidden="true" size={16} strokeWidth={1.8} />
            </SelectPrimitive.ScrollDownButton>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
