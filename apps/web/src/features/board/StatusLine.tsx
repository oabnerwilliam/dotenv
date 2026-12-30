// A linha acima das colunas: o comando, os tokens que destacam uma coluna e o botão atualizar.
import { STATUS_LABEL } from '@env/shared';
import { Check, RefreshCw } from 'lucide-react';
import { ReleasedNames, UncheckedBanner } from '../../components/env/RefreshOutcome';
import { Banner } from '../../components/ui/Banner';
import { IconButton } from '../../components/ui/IconButton';
import { cn } from '../../lib/cn';
import { displayError } from '../../lib/mutations';
import { useStatusLine } from './hooks/useStatusLine';
import { StatusCommand } from './StatusCommand';
import type { StatusLineProps } from './utils/types';

export const StatusLine = ({ slug, counts, highlighted, onHighlight, query }: StatusLineProps) => {
  const { busy, done, running, released, failed, error, refresh, toggle } = useStatusLine({
    query,
    highlighted,
    onHighlight,
  });

  return (
    <>
      <div data-fall="" className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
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
                  onClick={() => toggle(status)}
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
            {running && 'Atualizando o board…'}
            {released.length > 0 && <ReleasedNames names={released} />}
            {done && released.length === 0 && <span className="sr-only">Board atualizado.</span>}
          </p>
          <IconButton
            label="Atualizar o board"
            title="Atualizar o board"
            aria-disabled={busy}
            onClick={refresh}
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
      <UncheckedBanner failed={failed} />
      {error && (
        <Banner status="bloqueado" title="Não foi possível conferir as leituras">
          {displayError(error).message}
        </Banner>
      )}
    </>
  );
};
