// Um campo que se edita no lugar (história 30): o valor é um botão; o clique o troca pelo editor.
// Enter, escolher na lista ou sair do campo salvam; Esc desfaz. Botões só quando há o que
// decidir: a falha e a disputa.
import { useInlineField } from '../../hooks/useInlineField';
import type { InlineFieldProps } from '../../utils/types';
import { FieldEditor } from './FieldEditor';
import { InlineFieldFailure } from './InlineFieldFailure';
import { InlineFieldTaken } from './InlineFieldTaken';
import { InlineFieldValue } from './InlineFieldValue';

export const InlineField = <T,>(props: InlineFieldProps<T>) => {
  const { label, display, emptyLabel, emptyContext, editor, compact = false } = props;
  const {
    edit,
    box,
    button,
    problemId,
    sending,
    invalid,
    describedBy,
    failureText,
    takenText,
    open,
    onBlur,
    onEscape,
    onEnter,
    setDraft,
    pick,
    retry,
    saveMine,
    discard,
  } = useInlineField(props);

  if (!edit) {
    return (
      <InlineFieldValue
        ref={button}
        label={label}
        display={display}
        emptyLabel={emptyLabel}
        emptyContext={emptyContext}
        compact={compact}
        onClick={open}
      />
    );
  }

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
        <FieldEditor
          render={editor}
          draft={edit.draft}
          seen={edit.seen}
          setDraft={setDraft}
          pick={pick}
          sending={sending}
          invalid={invalid}
          describedBy={describedBy}
        />
      </div>
      {sending && <p className="text-[12.5px] text-fg-muted">Salvando…</p>}
      {failureText !== null && (
        <InlineFieldFailure
          id={problemId}
          message={failureText}
          onRetry={retry}
          onDiscard={discard}
        />
      )}
      {takenText !== null && (
        <InlineFieldTaken id={problemId} value={takenText} onSaveMine={saveMine} onKeep={discard} />
      )}
    </div>
  );
};
