// Um campo que se edita no lugar (história 30): o valor é um botão; o clique o troca pelo editor.
// Enter, escolher na lista ou sair do campo salvam; Esc desfaz. Botões só quando há o que
// decidir: a falha e a disputa.
import { TriangleAlert } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Button } from '../../../components/ui/Button';
import { FieldError } from '../../../components/ui/fieldParts';
import { cn } from '../../../lib/cn';
import { sameValue, type FieldId } from './editableFields';
import { useInlineEdits, type FieldHandle, type FlushResult } from './inlineEditsContext';

type Problem = { status: 'taken'; current: unknown } | { status: 'failed'; message: string };
type Status = { status: 'idle' } | { status: 'sending' } | Problem;
type Edit<T> = { draft: T; seen: T };

export type EditorProps<T> = {
  draft: T;
  /** O valor gravado quando o editor abriu. */
  seen: T;
  setDraft: (draft: T) => void;
  /** Salva este valor já (a escolha numa lista). */
  pick: (chosen: T) => void;
  sending: boolean;
  invalid: boolean;
  /** O id do erro ou do aviso de disputa, para o controle descrever. */
  describedBy: string | undefined;
};

type InlineFieldProps<T> = {
  field: FieldId;
  /** Como o campo se chama: o botão é "Editar :label: :valor". */
  label: string;
  /** O valor gravado, como `readField` o lê. */
  value: T;
  /** O valor na tela, quando fechado; sem valor, `null`. */
  display: ReactNode;
  /** O que o botão diz sem valor: "Adicionar Dev". */
  emptyLabel: string;
  /** Completa o nome do botão vazio, só para o leitor de tela: "de batch". */
  emptyContext?: string;
  /** O valor de outra pessoa, por extenso, no aviso de disputa. */
  describe: (current: T) => string;
  editor: (props: EditorProps<T>) => ReactNode;
  /** Numa célula de tabela: o valor não aumenta a altura da linha. */
  compact?: boolean;
  /** O editor abriu ou fechou: quem usa pode dar mais espaço a ele. */
  onEditingChange?: (editing: boolean) => void;
};

// O editor é desenhado por um componente, e não chamado direto: o que ele recebe lê referências,
// que só podem ser lidas em eventos, nunca durante o desenho.
function Editor<T>({
  render,
  ...props
}: EditorProps<T> & { render: (props: EditorProps<T>) => ReactNode }) {
  return render(props);
}

const VALUE_CLASS =
  'relative inline-flex min-h-11 min-w-11 max-w-full cursor-pointer items-center gap-2.5 rounded-sm border border-transparent py-1 text-left wrap-anywhere hover:border-line-strong hover:bg-surface-hover-2';

// A margem negativa alinha o texto com o que não se edita; o `cn` não troca uma classe por outra.
const SPACING = { normal: '-ml-[9px] px-2', compact: '-my-2 -ml-[7px] px-1.5' };

// Um campo de data com partes em branco tem valor vazio, e salvar isso apagaria a data gravada.
const INCOMPLETE = 'Complete a data e a hora.';

// Sem cursor para revelar o que é clicável, o valor é sublinhado.
const HINT_CLASS =
  'decoration-fg-muted decoration-dashed decoration-1 underline-offset-5 max-md:underline [@media(hover:none)]:underline';

export function InlineField<T>({
  field,
  label,
  value,
  display,
  emptyLabel,
  emptyContext,
  describe,
  editor,
  compact = false,
  onEditingChange,
}: InlineFieldProps<T>) {
  const { save, register } = useInlineEdits();
  const id = useId();
  const problemId = `${id}-problem`;
  const [edit, setEdit] = useState<Edit<T> | null>(null);
  const [status, setStatus] = useState<Status>({ status: 'idle' });
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // As mesmas duas coisas, lidas na hora: um clique no "Usar" chega antes de a tela mudar.
  const live = useRef<{ edit: Edit<T> | null; status: Status }>({ edit, status });
  const inflight = useRef<Promise<FlushResult> | null>(null);
  // O foco volta ao valor quando a pessoa fecha pelo teclado ou por um botão, não ao sair.
  const giveBack = useRef(false);

  const update = (next: Edit<T> | null, nextStatus: Status) => {
    live.current = { edit: next, status: nextStatus };
    setEdit(next);
    setStatus(nextStatus);
  };

  // O ticket ligado não tem campo de texto: o controle dele é o "Digitar à mão".
  const control = () =>
    box.current?.querySelector<HTMLElement>('input, select, textarea') ??
    box.current?.querySelector<HTMLElement>('button') ??
    null;

  const close = (returnFocus: boolean) => {
    giveBack.current = returnFocus;
    update(null, { status: 'idle' });
  };

  function commit(draft: T, returnFocus: boolean): Promise<FlushResult> {
    if (inflight.current) return inflight.current;
    const current = live.current.edit;
    if (!current) return Promise.resolve('clean');
    const target = control();
    if (target instanceof HTMLInputElement && target.validity.badInput) {
      update({ ...current, draft }, { status: 'failed', message: INCOMPLETE });
      return Promise.resolve('blocked');
    }
    if (sameValue(field, draft, current.seen)) {
      close(returnFocus);
      return Promise.resolve('clean');
    }
    update({ ...current, draft }, { status: 'sending' });
    const request = save(field, current.seen, draft).then((outcome): FlushResult => {
      inflight.current = null;
      if (outcome.status === 'saved') {
        // Quem foi para outro controle enquanto enviava não é trazido de volta.
        const still = !document.activeElement || document.activeElement === document.body;
        close(returnFocus && (still || Boolean(box.current?.contains(document.activeElement))));
        return 'saved';
      }
      update({ ...current, draft }, outcome as Problem);
      return 'blocked';
    });
    inflight.current = request;
    return request;
  }

  function flush(): Promise<FlushResult> {
    if (inflight.current) return inflight.current;
    const { edit: current, status: now } = live.current;
    if (!current) return Promise.resolve('clean');
    if (now.status !== 'idle') return Promise.resolve('blocked');
    return commit(current.draft, false);
  }

  const latest: FieldHandle = {
    isOpen: () => live.current.edit !== null,
    flush,
    focus: () => control()?.focus(),
  };
  // Registrado uma vez só, e sempre respondendo com o que vale agora.
  const handle = useRef(latest);
  useLayoutEffect(() => {
    handle.current = latest;
  });
  useEffect(
    () =>
      register({
        isOpen: () => handle.current.isOpen(),
        flush: () => handle.current.flush(),
        focus: () => handle.current.focus(),
      }),
    [register],
  );

  const editing = edit !== null;
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    if (wasEditing.current === editing) return;
    wasEditing.current = editing;
    onEditingChange?.(editing);
    if (editing) {
      const target = control();
      target?.focus();
      if (target instanceof HTMLInputElement && target.type === 'text') target.select();
    } else if (giveBack.current) {
      giveBack.current = false;
      button.current?.focus();
    }
    // `onEditingChange` só importa na troca, e não quando a função muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  // Sair do campo salva. Só depois de o clique terminar: o editor que fecha muda a altura da
  // tela, e o botão que a pessoa mirou sairia de debaixo do cursor.
  const pointerDown = useRef(false);
  const waiting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const leave = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // O foco voltou para dentro (o controle focado foi trocado por outro): ainda está no campo.
      if (box.current?.contains(document.activeElement)) return;
      // Uma falha ou uma disputa na tela esperam a escolha da pessoa.
      if (live.current.status.status === 'idle') void handle.current.flush();
    });
  }, []);
  useEffect(() => {
    if (!editing) return;
    const down = () => {
      pointerDown.current = true;
    };
    const up = () => {
      pointerDown.current = false;
      if (!waiting.current) return;
      waiting.current = false;
      leave();
    };
    // Dois cliques que tirariam o foco do campo sem a pessoa querer sair dele, o que o salvaria:
    // o segundo de um clique duplo, que cai no desenho novo, e o num texto do próprio editor (a
    // dica, o "nenhum ticket encontrado"). Num `input`, o duplo segue selecionando a palavra, e a
    // lista fica de fora para a barra de rolagem dela continuar arrastável.
    const keepFocus = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.closest('input, textarea, select, [role="listbox"]')) return;
      // Com falha ou disputa na tela, sair não salva, e o texto do aviso pode ser selecionado.
      const ownText =
        live.current.status.status === 'idle' &&
        box.current?.contains(target) &&
        !target.closest('button');
      if (event.detail > 1 || ownText) event.preventDefault();
    };
    document.addEventListener('mousedown', keepFocus, true);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    return () => {
      document.removeEventListener('mousedown', keepFocus, true);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
      pointerDown.current = false;
      waiting.current = false;
    };
  }, [editing, leave]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget;
    if (next && event.currentTarget.contains(next)) return;
    // A janela perdeu o foco, não o campo: a pessoa vai voltar para terminar.
    if (document.activeElement === event.target) return;
    if (pointerDown.current) waiting.current = true;
    else leave();
  }

  // Na captura: quando o Esc fecha uma lista, o campo de dentro ainda a tem aberta.
  function onEscape(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Escape') return;
    if ((event.target as HTMLElement).getAttribute('data-popup-open') === 'true') return;
    // Um envio em andamento não se desfaz.
    if (!inflight.current) close(true);
  }

  function onEnter(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Enter' || event.defaultPrevented || event.nativeEvent.isComposing) return;
    // Enter num botão é o clique dele.
    if (!(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    const current = live.current.edit;
    if (current) void commit(current.draft, true);
  }

  if (!edit) {
    return (
      <button
        ref={button}
        type="button"
        onClick={() => update({ draft: value, seen: value }, { status: 'idle' })}
        className={cn(VALUE_CLASS, SPACING[compact ? 'compact' : 'normal'])}
      >
        {/* O nome leva o texto que se vê (WCAG 2.5.3): quem usa comando de voz fala o valor. */}
        {display ? (
          <>
            <span className="sr-only">Editar {label}: </span>
            <span className={cn('min-w-0', HINT_CLASS)}>{display}</span>
          </>
        ) : (
          // O convite é um texto fixo: numa coluna estreita ele quebra entre as palavras, e nunca
          // no meio de uma, como um valor digitado pode.
          <span className={cn('min-w-0 wrap-normal text-fg-muted', HINT_CLASS)}>
            {emptyLabel}
            {emptyContext && <span className="sr-only"> {emptyContext}</span>}
          </span>
        )}
      </button>
    );
  }

  const sending = status.status === 'sending';

  // O foco sai do botão antes de ele sumir, sem que isso conte como sair do campo.
  const again = (seen: T) => {
    control()?.focus();
    update({ draft: edit.draft, seen }, { status: 'idle' });
    void commit(edit.draft, true);
  };

  return (
    // A caixa só ouve o que sobe dos controles dela.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      ref={box}
      // O Esc daqui é do campo, e não do modal (`popupEscape`).
      data-inline-editor=""
      className="flex w-full min-w-0 flex-col items-start gap-2"
      onBlur={onBlur}
      onKeyDownCapture={onEscape}
      onKeyDown={onEnter}
    >
      <div className="w-full min-w-0">
        <Editor
          render={editor}
          draft={edit.draft}
          seen={edit.seen}
          setDraft={(draft) => {
            if (!sending) update({ draft, seen: edit.seen }, { status: 'idle' });
          }}
          pick={(chosen) => void commit(chosen, true)}
          sending={sending}
          invalid={status.status === 'failed'}
          describedBy={
            status.status === 'failed' || status.status === 'taken' ? problemId : undefined
          }
        />
      </div>
      {sending && <p className="text-[12.5px] text-fg-muted">Salvando…</p>}
      {status.status === 'failed' && (
        <>
          <div id={problemId} role="alert">
            <FieldError id={`${problemId}-text`}>{status.message}</FieldError>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="accent" size="row" prompt onClick={() => again(edit.seen)}>
              Tentar de novo
            </Button>
            <Button variant="ghost" size="row" onClick={() => close(true)}>
              Descartar
            </Button>
          </div>
        </>
      )}
      {status.status === 'taken' && (
        <>
          <div
            id={problemId}
            role="alert"
            className="flex w-full gap-2.5 rounded-md border border-bloqueado/32 bg-bloqueado/10 px-3.5 py-3 text-[13.5px] leading-normal"
          >
            <TriangleAlert
              aria-hidden="true"
              size={18}
              strokeWidth={1.8}
              className="mt-0.5 shrink-0 text-bloqueado"
            />
            <p className="min-w-0 wrap-anywhere">
              Outra pessoa mudou este campo. Agora está{' '}
              <strong>{describe(status.current as T) || 'vazio'}</strong>
              {describe(status.current as T).endsWith('.') ? '' : '.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {/* Gravar por cima do valor novo, que agora a pessoa viu. */}
            <Button variant="orange" size="row" onClick={() => again(status.current as T)}>
              Salvar o meu
            </Button>
            <Button variant="ghost" size="row" onClick={() => close(true)}>
              Manter o atual
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
