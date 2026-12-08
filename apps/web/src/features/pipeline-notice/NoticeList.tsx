import { OBSERVATIONS_PER_SOURCE, type DeployObservation } from '@env/shared';
import { Tag } from '../../components/ui/Tag';
import { dataHora, tempoRelativo } from '../../lib/tempo';

/** Os últimos avisos recebidos. Ambiente, serviço e branch são texto do pipeline: em mono. */
export function NoticeList({
  observations,
  headingId,
}: {
  observations: DeployObservation[];
  headingId: string;
}) {
  const now = new Date();

  return (
    <div className="flex flex-col gap-3">
      <h3 id={headingId} className="text-sm font-semibold text-fg-soft">
        Deploys recentes
      </h3>
      {observations.length === 0 ? (
        <p className="text-sm text-fg-muted">
          Nenhum deploy registrado ainda. Depois de configurar o pipeline, ou quando a leitura do
          código encontrar um deploy, ele aparece aqui.
        </p>
      ) : (
        <ul aria-labelledby={headingId} className="flex flex-col">
          {observations.map((item) => (
            <li
              key={item.id}
              className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-subtle py-3"
            >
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
                <Tag>
                  {item.environmentMatched ? 'Ambiente ligado' : 'Ambiente sem correspondência'}
                </Tag>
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
          ))}
        </ul>
      )}
      <p className="text-[13px] text-fg-muted">
        Um deploy ligado a um ambiente e a um serviço cadastrados atualiza a branch e a data do
        serviço no board, se ninguém as digitou à mão. Guardamos os {OBSERVATIONS_PER_SOURCE} mais
        recentes de cada origem.
      </p>
    </div>
  );
}
