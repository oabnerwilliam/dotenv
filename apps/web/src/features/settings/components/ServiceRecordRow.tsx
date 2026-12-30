import { ArrowDown, ArrowUp, Trash2, TriangleAlert } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { ROW_CLASS, SERVICE_COLUMNS } from '../utils/constants';
import type { ServiceRecordRowProps } from '../utils/types';
import { OptionalData } from './OptionalData';
import { Values } from './Values';

export const ServiceRecordRow = ({
  service,
  missing,
  position,
  first,
  last,
  sending,
  onMove,
  onEdit,
  onRemove,
}: ServiceRecordRowProps) => {
  const { name, repositoryExternalId, baseBranch } = service;

  return (
    <li data-fall="" className={`${ROW_CLASS} ${SERVICE_COLUMNS}`}>
      {/* A lista ordenada já informa a posição ao leitor de tela. */}
      <span aria-hidden="true" className="w-8 shrink-0 font-mono text-[13px] text-fg-muted">
        {position}
      </span>
      <div className="min-w-0 flex-1 font-mono text-[13px] font-semibold wrap-anywhere">{name}</div>
      <Values
        contents="@3xl:contents"
        labelClass="@3xl:sr-only"
        items={[
          {
            label: 'Repositório',
            content: (
              <>
                <OptionalData value={repositoryExternalId} />
                {missing && (
                  <span className="mt-1 flex items-center gap-1.5 text-[13px] text-bloqueado">
                    <TriangleAlert
                      aria-hidden="true"
                      size={14}
                      strokeWidth={1.8}
                      className="shrink-0"
                    />
                    Fora da lista da conexão. Confira o caminho.
                  </span>
                )}
              </>
            ),
          },
          { label: 'Branch base', content: <OptionalData value={baseBranch} /> },
        ]}
      />
      <div className="flex w-full flex-wrap gap-2 @3xl:flex-nowrap @3xl:justify-end">
        {/* Desativados só por `aria-disabled`: o foco acompanha a linha movida. */}
        <span className="flex shrink-0 gap-2">
          <IconButton
            label={`Subir ${name}`}
            title="Subir"
            aria-disabled={first || sending}
            onClick={() => onMove(-1)}
          >
            <ArrowUp aria-hidden="true" size={16} strokeWidth={1.8} />
          </IconButton>
          <IconButton
            label={`Descer ${name}`}
            title="Descer"
            aria-disabled={last || sending}
            onClick={() => onMove(1)}
          >
            <ArrowDown aria-hidden="true" size={16} strokeWidth={1.8} />
          </IconButton>
        </span>
        <Button
          variant="ghost"
          size="row"
          aria-label={`Editar ${name}`}
          className="flex-auto @3xl:flex-none"
          onClick={onEdit}
        >
          Editar
        </Button>
        <Button
          variant="orange"
          size="row"
          aria-label={`Remover ${name}`}
          className="flex-auto @3xl:flex-none"
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />
          Remover
        </Button>
      </div>
    </li>
  );
};
