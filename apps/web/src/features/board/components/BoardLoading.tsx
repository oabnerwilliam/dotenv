import { envStatusSchema } from '@env/shared';
import { BoardColumns } from './BoardColumns';
import { CardSkeleton } from './CardSkeleton';
import { EnvColumn } from './EnvColumn';
import { StatusCommand } from './StatusCommand';
import { SKELETON_COUNTS } from '../utils/constants';
import type { BoardLoadingProps } from '../utils/types';

/** O board enquanto os dados não chegam: as colunas de verdade, com cards em esqueleto. */
export const BoardLoading = ({ slug }: BoardLoadingProps) => (
  <div role="status" aria-busy="true" className="flex min-w-0 flex-col gap-5">
    <span className="sr-only">Carregando ambientes</span>
    <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1">
      <StatusCommand slug={slug} />
      <span aria-hidden="true" className="text-[13.5px] text-fg-muted">
        Carregando ambientes…
      </span>
    </div>
    {/* Sem nada focável dentro, a própria caixa recebe o foco para rolar pelo teclado. */}
    <BoardColumns role="group" aria-label="Colunas do board" tabIndex={0}>
      {envStatusSchema.options.map((status) => (
        <EnvColumn key={status} status={status}>
          {Array.from({ length: SKELETON_COUNTS[status] }, (_, index) => (
            <CardSkeleton key={index} />
          ))}
        </EnvColumn>
      ))}
    </BoardColumns>
  </div>
);
