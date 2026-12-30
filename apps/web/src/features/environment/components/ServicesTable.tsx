import { ConsistencyLabel } from '../../board/components/ConsistencyLabel';
import { useServicesTable } from '../hooks/useServicesTable';
import { HEADER_CELL, STATE_TEXT } from '../utils/constants';
import type { EnvironmentSectionProps } from '../utils/types';
import { EnvSection } from './EnvSection';
import { NoServices } from './NoServices';
import { ServiceRow } from './ServiceRow';

/** A seção "Serviços" do modal: o resumo de consistência e uma linha por serviço. */
export const ServicesTable = ({ environment, onChanged }: EnvironmentSectionProps) => {
  const { consistency } = environment;
  const { rows, rescue, now } = useServicesTable(environment);

  return (
    <EnvSection
      title="Serviços"
      summary={consistency && <ConsistencyLabel consistency={consistency} full />}
    >
      {rows.length === 0 ? (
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
              {/* 88px: menos que isso, o "Adicionar" da data sem valor quebra no meio. */}
              <col className="w-[88px] md:w-[104px]" />
              {/* A partir de 1024px cabe o texto da situação; antes, só o ícone. */}
              {consistency && <col className="w-[34px] md:w-10 lg:w-[110px]" />}
            </colgroup>
            <thead className="bg-surface text-xs text-fg-muted">
              <tr>
                <th scope="col" className={HEADER_CELL}>
                  Serviço
                </th>
                <th scope="col" className={HEADER_CELL}>
                  Branch
                </th>
                <th scope="col" className={HEADER_CELL}>
                  Deploy
                </th>
                {consistency && (
                  <th scope="col" className={HEADER_CELL}>
                    <span className={STATE_TEXT}>Situação</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ service, diverges }) => (
                <ServiceRow
                  key={service.serviceId}
                  environment={environment}
                  onChanged={onChanged}
                  service={service}
                  now={now}
                  checked={consistency !== null}
                  diverges={diverges}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </EnvSection>
  );
};
