import type { EnvironmentServiceView, EnvironmentView } from '@env/shared';
import { Check, TriangleAlert } from 'lucide-react';
import { NotInformed } from '../../components/ui/NotInformed';
import { cn } from '../../lib/cn';
import { dataHora, tempoRelativo } from '../../lib/tempo';
import { ConsistencyLabel } from '../board/ConsistencyLabel';
import { DrawerSection } from './DrawerSection';
import { OriginTag } from './OriginTag';

const HEADER = 'h-9 px-1.5 py-1.5 text-left font-normal first:pl-3 last:pr-2.5';
const CELL = 'px-1.5 py-2.5 align-middle text-[13px] wrap-anywhere first:pl-3 last:pr-2.5';

/** A seção "Serviços" do drawer: o resumo de consistência e uma linha por serviço. */
export function ServicesTable({ environment }: { environment: EnvironmentView }) {
  const { services, consistency } = environment;
  const now = new Date();

  return (
    <DrawerSection
      title="Serviços"
      summary={consistency && <ConsistencyLabel consistency={consistency} full />}
    >
      {services.length === 0 ? (
        <p className="text-sm leading-normal text-fg-muted">
          Nenhum serviço cadastrado. Cadastre os serviços nas Configurações.
        </p>
      ) : (
        // `relative`: segura os textos `sr-only` dentro da caixa.
        <div className="relative overflow-hidden rounded-md border border-line">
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
  service: EnvironmentServiceView;
  now: Date;
  /** A validação está ligada: a linha tem a coluna de consistência. */
  checked: boolean;
  diverges: boolean;
};

function Row({ service, now, checked, diverges }: RowProps) {
  const { name, branch, deployedAt, origin } = service;
  const state = diverges ? 'diverge' : 'alinhado';
  const Icon = diverges ? TriangleAlert : Check;

  return (
    <tr className={cn('h-[52px] border-t border-line-subtle', diverges && 'bg-bloqueado/7')}>
      <th scope="row" className={cn(CELL, 'text-left font-mono font-semibold')}>
        {name}
      </th>
      <td className={cn(CELL, 'text-fg-soft')}>
        {branch ? (
          <div className="flex flex-col items-start gap-1">
            <span className="font-mono">{branch}</span>
            <OriginTag origin={origin} />
          </div>
        ) : (
          <NotInformed />
        )}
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
