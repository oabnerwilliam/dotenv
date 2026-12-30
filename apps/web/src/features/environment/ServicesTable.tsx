import { detectadoDiverge, type EnvironmentServiceView, type EnvironmentView } from '@env/shared';
import { Check, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Field } from '../../components/ui/Field';
import { NotInformed } from '../../components/ui/NotInformed';
import { cn } from '../../lib/cn';
import { dataHora, fromLocalInput, tempoRelativo, toLocalInput } from '../../lib/tempo';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { RestoreButton } from '../actions/components/RestoreButton';
import { ConsistencyLabel } from '../board/components/ConsistencyLabel';
import { SettingsLink } from '../settings/SettingsLink';
import { EnvSection } from './EnvSection';
import { InlineField } from './inline/InlineField';
import { OriginTag } from './OriginTag';

const HEADER = 'h-9 px-1.5 py-1.5 text-left font-normal first:pl-3 last:pr-2.5';
const CELL = 'px-1.5 py-2.5 align-middle text-[13px] wrap-anywhere first:pl-3 last:pr-2.5';
/** Abaixo de 1024px, o texto da situação fica só para o leitor de tela. */
const STATE_TEXT = 'sr-only lg:not-sr-only';

const BRANCH_HINT = 'Sem mudar a data, o deploy vale agora. Apagar a branch limpa a data.';

type ServicesTableProps = {
  environment: EnvironmentView;
  /** O ambiente mudou enquanto a pessoa decidia restaurar (409 `STATE_CHANGED`). */
  onChanged: () => void;
};

/** A seção "Serviços" do modal: o resumo de consistência e uma linha por serviço. */
export function ServicesTable({ environment, onChanged }: ServicesTableProps) {
  const { services, consistency } = environment;
  const now = new Date();
  // "Restaurar" deu certo e o botão sumiu com o foco nele: o foco vai ao nome do serviço.
  const rescue = useRescueFocus((lost) => {
    const id = lost.getAttribute('data-restore');
    return id ? document.querySelector<HTMLElement>(`th[data-service="${CSS.escape(id)}"]`) : null;
  });

  return (
    <EnvSection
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
              {/* 88px: menos que isso, o "Adicionar" da data sem valor quebra no meio. */}
              <col className="w-[88px] md:w-[104px]" />
              {/* A partir de 1024px cabe o texto da situação; antes, só o ícone. */}
              {consistency && <col className="w-[34px] md:w-10 lg:w-[110px]" />}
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
                    <span className={STATE_TEXT}>Situação</span>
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
    </EnvSection>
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
  const state = diverges ? 'Diverge' : 'Alinhado';
  const Icon = diverges ? TriangleAlert : Check;
  // O campo aberto na linha ocupa as colunas de branch, deploy e situação.
  const [editing, setEditing] = useState<'branch' | 'deployedAt' | null>(null);
  const span = checked ? 3 : 2;
  const open = (field: 'branch' | 'deployedAt') => (isOpen: boolean) =>
    setEditing(isOpen ? field : null);
  const when = (date: string) => dataHora(new Date(date), now);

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
      <td
        className={cn(CELL, 'text-fg-soft')}
        colSpan={editing === 'branch' ? span : 1}
        hidden={editing === 'deployedAt'}
      >
        <div className="flex flex-col items-start gap-1">
          <InlineField<string>
            key={environment.id}
            field={{ kind: 'branch', serviceId }}
            label={`branch de ${name}`}
            value={branch ?? ''}
            compact
            onEditingChange={open('branch')}
            describe={(value) => value}
            display={branch ? <span className="font-mono">{branch}</span> : null}
            emptyLabel="Adicionar branch"
            emptyContext={`de ${name}`}
            editor={({ draft, setDraft, sending, invalid, describedBy }) => (
              <Field
                label={`Branch de ${name}`}
                hint={BRANCH_HINT}
                mono
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                readOnly={sending}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
              />
            )}
          />
          {branch && editing !== 'branch' && <OriginTag origin={origin} />}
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
      <td
        className={cn(CELL, 'text-fg-muted')}
        colSpan={editing === 'deployedAt' ? span : 1}
        hidden={editing === 'branch'}
      >
        {/* Sem branch não há deploy a datar. Aberto, o editor fica mesmo que outro apague a branch. */}
        {branch || editing === 'deployedAt' ? (
          <InlineField<string | null>
            key={environment.id}
            field={{ kind: 'deployedAt', serviceId }}
            label={`data de deploy de ${name}`}
            value={deployedAt}
            compact
            onEditingChange={open('deployedAt')}
            describe={(value) => (value ? when(value) : '')}
            display={
              deployedAt ? (
                <time dateTime={deployedAt} title={when(deployedAt)}>
                  {tempoRelativo(new Date(deployedAt), now)}
                </time>
              ) : null
            }
            emptyLabel="Adicionar data"
            emptyContext={`de deploy de ${name}`}
            editor={({ draft, setDraft, sending, invalid, describedBy }) => (
              <Field
                label={`Deploy de ${name} (horário local)`}
                type="datetime-local"
                mono
                value={toLocalInput(draft)}
                onChange={(event) => setDraft(fromLocalInput(event.target.value))}
                readOnly={sending}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
              />
            )}
          />
        ) : (
          <NotInformed />
        )}
      </td>
      {checked && (
        <td className={CELL} hidden={editing !== null}>
          {branch ? (
            <span
              title={state}
              className={cn(
                'flex items-center gap-1.5',
                diverges ? 'text-bloqueado' : 'text-livre',
              )}
            >
              <Icon aria-hidden="true" size={15} strokeWidth={1.8} className="shrink-0" />
              <span className={STATE_TEXT}>{state}</span>
            </span>
          ) : (
            <>
              <span aria-hidden="true" className="lg:hidden">
                —
              </span>
              <span className={cn(STATE_TEXT, 'text-fg-muted')}>Sem branch</span>
            </>
          )}
        </td>
      )}
    </tr>
  );
}

/** Projeto sem serviços: o caminho até o cadastro, como link (aqui não há edição a perder). */
function NoServices() {
  return (
    <p className="text-sm leading-normal text-fg-muted">
      Nenhum serviço cadastrado. Cadastre os serviços em <SettingsLink page="servicos" />.
    </p>
  );
}
