import { Tag } from '../../../components/ui/Tag';
import { dataHora, tempoRelativo } from '../../../lib/tempo';
import type { ObservationRowProps } from '../utils/types';

/** Ambiente, serviço e branch são texto do pipeline: em mono. */
export const ObservationRow = ({ item }: ObservationRowProps) => {
  const now = new Date();
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-subtle py-3">
      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
        <p className="flex flex-wrap gap-x-2.5 font-mono text-[13.5px] wrap-anywhere">
          <span>
            <span className="sr-only">Ambiente </span>
            {item.environment}
          </span>
          <span>
            <span className="sr-only">Serviço </span>
            {item.service}
          </span>
        </p>
        <p className="font-mono text-sm font-medium wrap-anywhere">
          <span className="sr-only">Branch </span>
          {item.branch}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Tag>{item.environmentMatched ? 'Ambiente ligado' : 'Ambiente sem correspondência'}</Tag>
        <Tag>{item.serviceMatched ? 'Serviço ligado' : 'Serviço sem correspondência'}</Tag>
        <Tag>{item.source === 'code' ? 'Lido da plataforma' : 'Aviso do pipeline'}</Tag>
      </div>
      <time
        dateTime={item.deployedAt}
        title={dataHora(new Date(item.deployedAt), now)}
        className="text-[13px] whitespace-nowrap text-fg-muted max-md:basis-full"
      >
        {tempoRelativo(new Date(item.deployedAt), now)}
      </time>
    </li>
  );
};
