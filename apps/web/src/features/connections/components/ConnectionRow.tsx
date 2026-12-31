import { CONNECTION_KIND_LABEL, CONNECTION_STATE_LABEL } from '@env/shared';
import { Trash2 } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useConnectionRow } from '../hooks/useConnectionRow';
import type { ConnectionRowProps } from '../utils/types';
import { ConnectionState } from './ConnectionState';

export const ConnectionRow = ({ connection, canManage, onEdit, onRemove }: ConnectionRowProps) => {
  const { name, kind, providerName, baseUrl, state, lastCheckedAt } = connection;
  const { address, checkedOn, testError, testedState, testBlocked, testTitle, testLabel, runTest } =
    useConnectionRow({ connection });

  return (
    <li
      data-fall=""
      className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-subtle py-3 last:pb-0"
    >
      <div className="flex min-w-0 flex-1 basis-full flex-col gap-1 md:basis-[260px]">
        <p className="text-sm font-semibold wrap-anywhere">{name}</p>
        <p className="text-[13px] wrap-anywhere text-fg-muted">
          {CONNECTION_KIND_LABEL[kind]} · {providerName}
          {baseUrl && (
            <>
              {' · '}
              <span className="font-mono">{address}</span>
            </>
          )}
        </p>
        <p className="text-[13px] wrap-anywhere text-fg-muted">
          Token salvo
          {lastCheckedAt && (
            <>
              {' · verificada em '}
              <time dateTime={lastCheckedAt}>{checkedOn}</time>
            </>
          )}
        </p>
      </div>
      <ConnectionState state={state} className="md:ml-auto" />
      {testError && (
        <p role="alert" className="basis-full text-[13px] wrap-anywhere text-uso">
          {testError}
        </p>
      )}
      {testedState && (
        <p role="status" className="sr-only">
          {name}: {CONNECTION_STATE_LABEL[testedState]}.
        </p>
      )}
      {canManage && (
        <div className="flex w-full flex-wrap gap-2 md:w-auto md:justify-end">
          {/* Só `aria-disabled`: continua focável e explica. */}
          <Button
            variant="ghost"
            size="sm"
            aria-disabled={testBlocked ? 'true' : undefined}
            aria-label={`Testar conexão ${name}`}
            title={testTitle}
            className="flex-auto md:flex-none"
            onClick={runTest}
          >
            {testLabel}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Editar ${name}`}
            className="flex-auto md:flex-none"
            onClick={onEdit}
          >
            Editar
          </Button>
          <Button
            variant="orange"
            size="sm"
            aria-label={`Remover ${name}`}
            className="flex-auto md:flex-none"
            onClick={onRemove}
          >
            <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />
            Remover
          </Button>
        </div>
      )}
    </li>
  );
};
