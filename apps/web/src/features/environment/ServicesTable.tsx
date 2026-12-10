import { detectadoDiverge, type EnvironmentServiceView, type EnvironmentView } from '@env/shared';
import { Check, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { NotInformed } from '../../components/ui/NotInformed';
import { cn } from '../../lib/cn';
import { dataHora, tempoRelativo } from '../../lib/tempo';
import { focusTitleOnClick } from '../../lib/titleFocus';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { RestoreButton } from '../actions/RestoreButton';
import { ConsistencyLabel } from '../board/ConsistencyLabel';
import { useProject } from '../projects/ProjectScope';
import { settingsPath } from '../settings/settingsPages';
import { DrawerSection } from './DrawerSection';
import { OriginTag } from './OriginTag';

const HEADER = 'h-9 px-1.5 py-1.5 text-left font-normal first:pl-3 last:pr-2.5';
const CELL = 'px-1.5 py-2.5 align-middle text-[13px] wrap-anywhere first:pl-3 last:pr-2.5';

type ServicesTableProps = {
  environment: EnvironmentView;
  /** O ambiente mudou enquanto a pessoa decidia restaurar (409 `STATE_CHANGED`). */
  onChanged: () => void;
};

/** A seção "Serviços" do drawer: o resumo de consistência e uma linha por serviço. */
export function ServicesTable({ environment, onChanged }: ServicesTableProps) {
  const { services, consistency } = environment;
  const now = new Date();
  // "Restaurar" deu certo e o botão sumiu com o foco nele: o foco vai ao nome do serviço.
  const rescue = useRescueFocus((lost) => {
    const id = lost.getAttribute('data-restore');
    return id ? document.querySelector<HTMLElement>(`th[data-service="${CSS.escape(id)}"]`) : null;
  });

  return (
    <DrawerSection
      title="Serviços"
      summary={consistency && <ConsistencyLabel consistency={consistency} full />}
    >
      {services.length === 0 ? (
        <NoServices />
      ) : (
        // `relative`: segura os textos `sr-only` dentro da caixa.
        <div {...rescue} className="relative overflow-hidden rounded-md border border-line">
          <table className="w-full table-fixed border-collapse">
            <caption className="sr-only">Serviços do ambiente</caption>
            {/* Colunas mais estreitas abaixo de 768px: a tabela não rola na horizontal. */}
            <colgroup>
              <col className="w-[72px] md:w-24" />
              <col />
              <col className="w-[76px] md:w-[104px]" />
              {consistency && <col className="w-[34px] md:w-10" />}
            </colgroup>
            <thead className="bg-surface text-xs text-fg-muted">
              <tr>
                <th scope="col" className={HEADER}>
                  Serviço
                </th>
                <th scope="col" className={HEADER}>
                  Branch
                </th>
                <th scope="col" className={HEADER}>
                  Deploy
                </th>
                {consistency && (
                  <th scope="col" className={HEADER}>
                    <span className="sr-only">Consistência</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {services.map((service) => (
                <Row
                  key={service.serviceId}
                  environment={environment}
                  onChanged={onChanged}
                  service={service}
                  now={now}
                  checked={consistency !== null}
                  diverges={consistency?.divergentes.includes(service.name) ?? false}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DrawerSection>
  );
}

type RowProps = {
  environment: EnvironmentView;
  onChanged: () => void;
  service: EnvironmentServiceView;
  now: Date;
  /** A validação está ligada: a linha tem a coluna de consistência. */
  checked: boolean;
  diverges: boolean;
};

function Row({ environment, onChanged, service, now, checked, diverges }: RowProps) {
  const { serviceId, name, branch, deployedAt, origin, detected } = service;
  const state = diverges ? 'diverge' : 'alinhado';
  const Icon = diverges ? TriangleAlert : Check;

  return (
    <tr className={cn('h-[52px] border-t border-line-subtle', diverges && 'bg-bloqueado/7')}>
      <th
        scope="row"
        // Focável só por código: é para onde o foco volta depois de "Restaurar".
        tabIndex={-1}
        data-service={serviceId}
        className={cn(CELL, 'text-left font-mono font-semibold')}
      >
        {name}
      </th>
      <td className={cn(CELL, 'text-fg-soft')}>
        <div className="flex flex-col items-start gap-1">
          {branch ? (
            <>
              <span className="font-mono">{branch}</span>
              <OriginTag origin={origin} />
            </>
          ) : (
            <NotInformed />
          )}
          {detected && detectadoDiverge(service) && (
            <div className="mt-1.5 flex flex-col items-start gap-1 border-l-2 border-line-strong pt-1.5 pl-2">
              <span className="text-xs text-fg-muted">
                Detectado ·{' '}
                <time
                  dateTime={detected.deployedAt}
                  title={dataHora(new Date(detected.deployedAt), now)}
                >
                  {tempoRelativo(new Date(detected.deployedAt), now)}
                </time>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono">{detected.branch}</span>
                <OriginTag origin={detected.origin} />
              </div>
              <RestoreButton environment={environment} service={service} onChanged={onChanged} />
            </div>
          )}
        </div>
      </td>
      <td className={cn(CELL, 'text-fg-muted')}>
        {deployedAt ? (
          <time dateTime={deployedAt} title={dataHora(new Date(deployedAt), now)}>
            {tempoRelativo(new Date(deployedAt), now)}
          </time>
        ) : (
          <NotInformed />
        )}
      </td>
      {checked && (
        <td className={CELL}>
          {branch ? (
            <span title={state} className={diverges ? 'text-bloqueado' : 'text-livre'}>
              <Icon aria-hidden="true" size={15} strokeWidth={1.8} />
              <span className="sr-only">{state}</span>
            </span>
          ) : (
            <>
              <span aria-hidden="true">—</span>
              <span className="sr-only">sem branch</span>
            </>
          )}
        </td>
      )}
    </tr>
  );
}

/** Projeto sem serviços: o caminho até o cadastro, como link (aqui não há edição a perder). */
function NoServices() {
  const { slug } = useProject();
  const services = settingsPath(slug, 'servicos');

  return (
    <p className="text-sm leading-normal text-fg-muted">
      Nenhum serviço cadastrado. Cadastre os serviços em{' '}
      <Link
        to={services}
        // O drawer some com o board: a subpágina que chega põe o foco no título.
        onClick={focusTitleOnClick(services)}
        className="inline-flex min-h-11 items-center text-accent underline"
      >
        Configurações &gt; Serviços
      </Link>
      .
    </p>
  );
}
