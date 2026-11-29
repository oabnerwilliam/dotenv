// A linha acima das colunas: o comando, os tokens que destacam uma coluna e o botão atualizar.
import { STATUS_LABEL, type EnvStatus } from '@env/shared';
import { Check, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '../../components/ui/IconButton';
import { cn } from '../../lib/cn';

export function StatusCommand({ slug }: { slug: string }) {
  return (
    <p className="min-w-0 font-mono text-[13px] wrap-anywhere text-fg-muted">
      <span aria-hidden="true" className="text-accent">
        ${' '}
      </span>
      <span>{`env status --project=${slug}`}</span>
    </p>
  );
}

type StatusLineProps = {
  slug: string;
  counts: { status: EnvStatus; count: number }[];
  highlighted: EnvStatus | null;
  onHighlight: (status: EnvStatus | null) => void;
  query: {
    isFetching: boolean;
    dataUpdatedAt: number;
    isError: boolean;
    refetch: (options: { cancelRefetch: boolean }) => Promise<{
      isError: boolean;
      dataUpdatedAt: number;
    }>;
  };
};

export function StatusLine({ slug, counts, highlighted, onHighlight, query }: StatusLineProps) {
  // Só a atualização pedida pela pessoa é anunciada. `doneAt` guarda a resposta anunciada:
  // quando uma busca automática traz outra, o aviso sai.
  const [requested, setRequested] = useState<{ running: boolean; doneAt?: number }>({
    running: false,
  });
  const busy = query.isFetching;
  const done = !query.isError && requested.doneAt === query.dataUpdatedAt;

  async function refresh() {
    if (busy) return;
    setRequested({ running: true });
    // `cancelRefetch: false`: um segundo clique antes de a tela mudar aproveita o mesmo pedido.
    const result = await query.refetch({ cancelRefetch: false });
    setRequested({
      running: false,
      doneAt: result.isError ? undefined : result.dataUpdatedAt,
    });
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
      <div className="flex max-w-full min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
        <StatusCommand slug={slug} />
        <div
          role="group"
          aria-label="Destacar coluna por status"
          className="flex flex-wrap gap-x-2 gap-y-1"
        >
          {counts.map(({ status, count }) => {
            const pressed = highlighted === status;
            return (
              <button
                key={status}
                type="button"
                data-status={status}
                aria-pressed={pressed}
                title="Destacar coluna"
                onClick={() => onHighlight(pressed ? null : status)}
                className={cn(
                  'inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-sm border px-3 font-mono text-[13px] font-medium text-(--status) lowercase',
                  pressed
                    ? 'border-(--status)/60 bg-(--status)/16'
                    : 'border-transparent hover:bg-(--status)/8',
                )}
              >
                {pressed ? (
                  <Check aria-hidden="true" size={14} strokeWidth={1.8} />
                ) : (
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-(--status)" />
                )}
                {count} {STATUS_LABEL[status]}
              </button>
            );
          })}
        </div>
      </div>
      <div className="ml-auto flex items-center gap-3">
        {/* Existe antes de ter texto, para o leitor de tela anunciar. */}
        <p role="status" className="text-[13.5px] text-fg-muted">
          {requested.running && 'Atualizando o board…'}
          {done && <span className="sr-only">Board atualizado.</span>}
        </p>
        <IconButton
          label="Atualizar o board"
          title="Atualizar o board"
          aria-disabled={busy}
          onClick={() => void refresh()}
        >
          <RefreshCw
            aria-hidden="true"
            size={18}
            strokeWidth={1.8}
            className={cn(busy && 'animate-spin')}
          />
        </IconButton>
      </div>
    </div>
  );
}
