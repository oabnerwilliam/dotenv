// As peças das listas de cadastro (ambientes e serviços). Em painel estreito, cada linha empilha
// nome, valores com rótulo e ações; as colunas ficam com cada painel, por consulta de contêiner.
import { Plus } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';

export const ROW_CLASS =
  'flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-subtle py-3';

/** Um valor da linha, com o rótulo que em colunas fica só para o leitor de tela. */
type Value = { label: string; content: ReactNode };

/** `contents` e `labelClass` vêm do painel: em colunas, o `dl` entra na grade da linha. */
type ValuesProps = { items: Value[]; contents: string; labelClass: string };

export function Values({ items, contents, labelClass }: ValuesProps) {
  return (
    <dl className={`flex w-full flex-col gap-1.5 ${contents}`}>
      {items.map(({ label, content }) => (
        <div
          key={label}
          className={`grid grid-cols-[120px_minmax(0,1fr)] items-baseline gap-3 ${contents}`}
        >
          <dt className={`text-xs text-fg-muted ${labelClass}`}>{label}</dt>
          <dd className="min-w-0 text-[13px] wrap-anywhere text-fg-soft">{content}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Um dado em mono, ou um travessão quando não foi informado. */
export function OptionalData({ value }: { value: string | null }) {
  if (value !== null) return <span className="font-mono">{value}</span>;
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Não informado</span>
    </>
  );
}

export function EmptyList({ children }: { children: ReactNode }) {
  return <p className="border-t border-line-subtle pt-4 text-sm text-fg-muted">{children}</p>;
}

type AddButtonProps = {
  label: string;
  /** Por que não dá para incluir agora. O botão continua focável e explica abaixo. */
  blocked?: string;
  onClick: () => void;
};

export function AddButton({ label, blocked, onClick }: AddButtonProps) {
  const reasonId = useId();

  return (
    <>
      <Button
        variant="ghost"
        aria-disabled={blocked ? true : undefined}
        aria-describedby={blocked ? reasonId : undefined}
        className="w-full border-dashed"
        onClick={() => {
          if (!blocked) onClick();
        }}
      >
        <Plus aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0" />
        {label}
      </Button>
      {blocked && (
        <p id={reasonId} className="text-[13.5px] text-fg-muted">
          {blocked}
        </p>
      )}
    </>
  );
}
